import type { youtube_v3 } from '@googleapis/youtube'

import type { HttpAppConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle } from '#src/server/lifecycle'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { type HttpServerHandle, startHttpServer } from '#src/transport/http'

import { createDuplicateErrorCheck } from './createDuplicateErrorCheck.ts'
import { createProcessShutdown } from './processShutdown.ts'

type FailureName =
  typeof EN.UNEXPECTED_ERROR | typeof EN.MCP_RUNTIME_ERROR | typeof EN.HTTP_SERVER_ERROR

/**
 * Creates a runner that manages the HTTP listener, connections, and tool shutdown.
 *
 * @remarks
 * start takes a client and HTTP settings and schedules the listener startup.
 * Stopping during startup aborts the pending listener and closes any handle received afterward.
 * Listener failures start process shutdown. Individual request failures are reported locally.
 *
 * @returns The start method and shutdown controller used to request and await shutdown.
 */
export const createHttpRunner = () => {
  let handle: HttpServerHandle | undefined
  let pendingStartup: Promise<void> = Promise.resolve()

  const startupController = new AbortController()
  const startupAbortReason = new Error('HTTP startup was stopped.')
  const isDuplicateError = createDuplicateErrorCheck()

  /**
   * Logs a runtime failure unless the same Error has already been reported.
   *
   * @param event - Log event name for this failure.
   * @param name - Application error category.
   * @param cause - Original failure observed by the runner.
   * @returns No value.
   */
  const recordFailure = (event: string, name: FailureName, cause: unknown): void => {
    if (isDuplicateError(cause)) {
      return
    }
    logger.error(event, { error: new AppError(name, { cause }) })
  }

  /**
   * Record the request failure locally so the server can continue handling other requests.
   *
   * @param cause - Request or MCP handler failure.
   * @returns No value.
   */
  const reportError = (cause: unknown): void => {
    recordFailure('mcp.runtime_failed', EN.MCP_RUNTIME_ERROR, cause)
  }

  /**
   * Logs a listener or shutdown failure at server scope.
   *
   * @param cause - Failure observed by the HTTP runner.
   * @returns No value.
   */
  const reportHttpError = (cause: unknown): void => {
    recordFailure('server.runtime_failed', EN.HTTP_SERVER_ERROR, cause)
  }

  const lifecycle = createMcpServerLifecycle(reportError)
  const shutdown = createProcessShutdown<
    | 'CONFIGURATION_ERROR'
    | 'STARTUP_ERROR'
    | 'HTTP_SERVER_ERROR'
    | 'UNEXPECTED_ERROR'
    | 'SIGINT'
    | 'SIGTERM'
  >({
    reportError,
    beginCleanup: () => {
      // Stop new MCP instances, cancel startup, and begin closing connections in parallel.
      const pendingLifecycle = lifecycle.close()
      startupController.abort(startupAbortReason)
      const pendingTransport = Promise.resolve()
        .then(() => handle?.close())
        .catch(reportHttpError)
      return [pendingLifecycle, pendingTransport, pendingStartup]
    },
    onDeadline: () => {
      handle?.forceClose()
    },
  })

  /**
   * Schedules the HTTP listener and prepares tool dependencies shared by requests.
   *
   * @param youtubeClient - API-key client used by video information and subtitle tools.
   * @param config - Validated HTTP startup configuration.
   * @returns No value. The listener starts asynchronously.
   */
  const start = (youtubeClient: youtube_v3.Youtube, config: HttpAppConfig): void => {
    logger.info('server.starting')

    // Assign the promise before starting so a synchronous stop can await it.
    pendingStartup = Promise.resolve()
      .then(async () => {
        if (shutdown.stopping) {
          return
        }

        // Share transcript storage and authorization lookup across per-request MCP instances.
        const dependencies = createToolDependencies(youtubeClient, (cleanup) =>
          lifecycle.trackCleanup(cleanup),
        )
        const started = await startHttpServer(
          () => createMcpServer(dependencies, lifecycle, reportError),
          config.http,
          {
            shutdownSignal: startupController.signal,
            reportError,
            onServerError: (cause) => {
              reportHttpError(cause)
              void shutdown.stop('HTTP_SERVER_ERROR')
            },
          },
        )

        handle = started
        if (shutdown.stopping) {
          // Close the returned resources even when listening succeeds after a stop request.
          await started.close()
          return
        }

        logger.info('server.started', {
          params: { host: started.host, port: started.port, path: started.path },
        })
      })
      .catch((cause: unknown) => {
        const abortedByStop =
          shutdown.stopping &&
          startupController.signal.aborted &&
          (cause === startupAbortReason ||
            (cause instanceof Error &&
              cause.name === 'AbortError' &&
              cause.cause === startupAbortReason))

        if (abortedByStop) {
          return
        }

        // Distinguish startup failure from failure to close a handle received after stopping.
        recordFailure(
          handle === undefined ? 'server.startup_failed' : 'server.runtime_failed',
          EN.HTTP_SERVER_ERROR,
          cause,
        )
        // Avoid waiting on shutdown from pendingStartup because shutdown awaits pendingStartup.
        void shutdown.stop('HTTP_SERVER_ERROR')
      })
  }

  return { shutdown, start }
}
