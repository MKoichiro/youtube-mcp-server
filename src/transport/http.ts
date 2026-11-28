import { once } from 'node:events'
import { createServer, type Server } from 'node:http'

import { hostHeaderValidation, originValidation, toNodeHandler } from '@modelcontextprotocol/node'
import { createMcpHandler, type McpServerFactory } from '@modelcontextprotocol/server'

import type { HttpConfig } from '#src/config'
import type { ReportError } from '#src/server/lifecycle'

const HOST = '127.0.0.1'
const MCP_PATH = '/mcp'
const MAX_REQUEST_BODY_SIZE = 4 * 1024 * 1024
const MAX_HEADER_SIZE = 16 * 1024
const HEADERS_TIMEOUT_MS = 60_000
const REQUEST_TIMEOUT_MS = 300_000
const KEEP_ALIVE_TIMEOUT_MS = 5_000

/** Operations for shutting down the HTTP listener and MCP handler. */
export interface HttpServerHandle {
  /** Host used by the listener. */
  readonly host: string
  /** Actual port assigned to the listener. */
  readonly port: number
  /** Path that accepts MCP requests. */
  readonly path: string
  /**
   * Stops accepting requests and waits for handler shutdown. Repeated calls share the same promise.
   *
   * @returns The shared promise settled when both the HTTP server and MCP handler finish closing.
   * @throws Rejects when the HTTP server fails to close.
   */
  close(): Promise<void>
  /**
   * Stops accepting requests and forcibly closes active HTTP connections.
   *
   * @returns No value.
   */
  forceClose(): void
}

/** Startup cancellation and reporting callbacks for request and listener failures. */
export interface HttpServerOptions {
  /** Signal for cancelling startup and stopping acceptance of new requests. */
  shutdownSignal: AbortSignal
  /** Reports failures in individual requests or the MCP handler. */
  reportError: ReportError
  /** Reports listener failures after startup and close failures during forced shutdown. */
  onServerError: ReportError
}

/**
 * Starts a loopback Streamable HTTP listener at /mcp.
 *
 * @remarks
 * Binds to 127.0.0.1 and enforces Host, Origin, and request body limits.
 * Routes request failures to reportError and post-startup listener failures to onServerError.
 *
 * @param factory - Factory for the MCP instance serving a request.
 * @param config - Validated HTTP configuration.
 * @param options - Startup cancellation signal and error callbacks.
 * @returns A handle for shutting down HTTP resources once the listener is ready.
 * @throws Rejects after closing allocated resources if startup fails or is cancelled.
 */
export const startHttpServer = async (
  factory: McpServerFactory,
  config: HttpConfig,
  options: HttpServerOptions,
): Promise<HttpServerHandle> => {
  const { shutdownSignal, reportError, onServerError } = options
  shutdownSignal.throwIfAborted()

  const handler = createMcpHandler(factory, {
    legacy: 'stateless',
    responseMode: 'auto',
    maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
    onerror: reportError,
  })

  let httpServer: Server | undefined
  let stopping = false
  let started = false
  let closing: Promise<void> | undefined
  let pendingListening: Promise<unknown[]> | undefined
  const waitingController = new AbortController()

  /**
   * Use a regular function so repeated calls share promise identity.
   *
   * @returns The shared promise settled after HTTP and MCP shutdown.
   * @throws Rejects if closing the HTTP server fails.
   */
  const close = (): Promise<void> => {
    stopping = true
    if (closing !== undefined) {
      return closing
    }

    // Stop the Node listener from accepting new requests synchronously.
    const pendingHttp = new Promise<void>((resolve, reject) => {
      if (httpServer === undefined) {
        resolve()
        return
      }

      httpServer.close((error) => {
        if (error !== undefined && !('code' in error && error.code === 'ERR_SERVER_NOT_RUNNING')) {
          reject(error)
          return
        }
        resolve()
      })
    })

    // Start MCP shutdown while HTTP connections are still closing.
    const pendingMcp = Promise.resolve()
      .then(() => handler.close())
      .catch(reportError)

    closing = Promise.allSettled([pendingHttp, pendingMcp]).then(([httpResult]) => {
      if (httpResult.status === 'rejected') {
        // Propagate Node shutdown failures to the runner's HTTP error handler.
        throw httpResult.reason
      }
    })
    return closing
  }

  /**
   * Disconnects active HTTP clients after initiating shutdown.
   *
   * @returns No value.
   */
  const forceClose = (): void => {
    // Stop accepting requests before disconnecting active connections.
    void close().catch(onServerError)
    httpServer?.closeAllConnections()
  }

  try {
    const validateHost = hostHeaderValidation([...config.allowedHostnames])
    const validateOrigin = originValidation([...config.allowedOriginHostnames])
    const handleMcpRequest = toNodeHandler(handler, {
      maxRequestBodySize: MAX_REQUEST_BODY_SIZE,
      onerror: reportError,
    })

    const server = createServer(
      {
        maxHeaderSize: MAX_HEADER_SIZE,
        headersTimeout: HEADERS_TIMEOUT_MS,
        requestTimeout: REQUEST_TIMEOUT_MS,
        keepAliveTimeout: KEEP_ALIVE_TIMEOUT_MS,
      },
      (request, response) => {
        void (async () => {
          if (stopping || shutdownSignal.aborted) {
            response.writeHead(503, { Connection: 'close' })
            response.end()
            return
          }

          // A false result means the guard already sent a 403 response.
          if (!validateHost(request, response) || !validateOrigin(request, response)) {
            return
          }

          let pathname: string
          try {
            pathname = new URL(request.url ?? '/', 'http://127.0.0.1').pathname
          } catch {
            response.writeHead(400, { Connection: 'close' })
            response.end()
            return
          }

          if (pathname !== MCP_PATH) {
            response.writeHead(404)
            response.end()
            return
          }

          // Delegate body reading, protocol validation, and JSON or SSE responses to the SDK.
          // Omit undefined optional keys to satisfy exactOptionalPropertyTypes.
          await handleMcpRequest(
            {
              ...(request.method === undefined ? {} : { method: request.method }),
              ...(request.url === undefined ? {} : { url: request.url }),
              headers: request.headers,
              [Symbol.asyncIterator]: () => request[Symbol.asyncIterator](),
            },
            response,
          )
        })().catch((cause: unknown) => {
          // Handle rejections outside the adapter, such as response write failures.
          reportError(cause)
          response.destroy()
        })
      },
    )
    httpServer = server

    // Switch on the listening event to capture failures before the await resumes.
    server.once('listening', () => {
      started = true
    })
    server.on('error', (cause) => {
      if (started) {
        onServerError(cause)
      }
      // The pending once promise receives errors during startup.
    })

    pendingListening = once(server, 'listening', {
      signal: AbortSignal.any([shutdownSignal, waitingController.signal]),
    })

    shutdownSignal.throwIfAborted()
    server.listen(config.port, HOST)
    await pendingListening
    shutdownSignal.throwIfAborted()

    const address = server.address()
    if (address === null || typeof address === 'string') {
      throw new Error('Expected a TCP listening address.')
    }
    return { host: HOST, port: address.port, path: MCP_PATH, close, forceClose }
  } catch (cause) {
    // Cancel event waits even when listen throws synchronously.
    waitingController.abort()

    const pendingCleanup = close()
    // Reclaim connections already accepted if startup cannot return a handle.
    httpServer?.closeAllConnections()

    const [, cleanupResult] = await Promise.allSettled([pendingListening, pendingCleanup])
    if (cleanupResult.status === 'rejected') {
      // Report cleanup failures even when they coincide with startup cancellation.
      throw new AggregateError([cause, cleanupResult.reason], 'HTTP startup cleanup failed.', {
        cause,
      })
    }
    throw cause
  } finally {
    waitingController.abort()
  }
}
