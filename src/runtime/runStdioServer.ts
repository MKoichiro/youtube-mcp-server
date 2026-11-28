import type { youtube_v3 } from '@googleapis/youtube'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle } from '#src/server/lifecycle'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { startStdioServer } from '#src/transport/stdio'

import { createDuplicateErrorCheck } from './createDuplicateErrorCheck.ts'
import { createProcessShutdown } from './processShutdown.ts'

/**
 * Creates a runner that manages the stdio connection and waits for tools to finish.
 *
 * @remarks
 * start connects stdio using the shared client.
 * Closing the connection starts process shutdown with reason CONNECTION_CLOSED.
 *
 * @returns The start method and shutdown controller used to request and await shutdown.
 */
export const createStdioRunner = () => {
  let handle: ReturnType<typeof startStdioServer> | null = null
  const isDuplicateError = createDuplicateErrorCheck()

  /**
   * Records runtime failures once per Error instance.
   *
   * @param cause - Failure observed by the transport or server.
   * @returns No value.
   */
  const reportError = (cause: unknown): void => {
    // Coalesce the same Error reported by the transport and the server.
    if (isDuplicateError(cause)) {
      return
    }
    logger.error('mcp.runtime_failed', { error: new AppError(EN.MCP_RUNTIME_ERROR, { cause }) })
  }

  const lifecycle = createMcpServerLifecycle(reportError)
  const shutdown = createProcessShutdown<
    | 'CONFIGURATION_ERROR'
    | 'STARTUP_ERROR'
    | 'CONNECTION_CLOSED'
    | 'UNEXPECTED_ERROR'
    | 'SIGINT'
    | 'SIGTERM'
  >({
    reportError,
    beginCleanup: () => {
      // Stop new instances and start closing MCP and stdio resources in parallel.
      const pendingLifecycle = lifecycle.close()
      const pendingTransport = Promise.resolve().then(() => handle?.close())
      return [pendingLifecycle, pendingTransport]
    },
  })

  /**
   * Prepares tool dependencies once and starts the stdio connection.
   *
   * @param youtubeClient - API-key client used by video information and subtitle tools.
   * @returns No value. The connection is initiated before returning.
   */
  const start = (youtubeClient: youtube_v3.Youtube): void => {
    logger.info('server.starting')
    const dependencies = createToolDependencies(youtubeClient, (cleanup) =>
      lifecycle.trackCleanup(cleanup),
    )
    handle = startStdioServer(
      () => createMcpServer(dependencies, lifecycle, reportError),
      () => void shutdown.stop('CONNECTION_CLOSED'),
      reportError,
    )
  }

  return { shutdown, start }
}
