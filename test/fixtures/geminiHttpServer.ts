import { createServer, type IncomingHttpHeaders, type ServerResponse } from 'node:http'
import { text } from 'node:stream/consumers'

/** Request received by the Gemini fixture, recorded after its whole body has arrived. */
export type GeminiHttpRequest = {
  /** HTTP method observed by Node.js. */
  readonly method: string | undefined
  /** Request URL resolved against the fixture's listening address. */
  readonly url: URL
  /** Request headers with lowercase names, including x-goog-api-key when the SDK sends a key. */
  readonly headers: IncomingHttpHeaders
  /** Request body as received, before any JSON parsing. */
  readonly body: string
}

/**
 * Builds the fixture's response to one recorded request.
 *
 * @param request - The recorded request, already appended to the fixture's request list.
 * @param response - Node.js response for the request. The handler decides when and how to end it.
 * @returns No value. The handler may respond later or destroy the socket.
 */
export type GeminiHttpHandler = (request: GeminiHttpRequest, response: ServerResponse) => void

/** Local HTTP server used as the Gemini SDK's endpoint. */
export type GeminiHttpServer = {
  /** Loopback origin without a trailing slash, for the client's base URL. */
  readonly baseUrl: string
  /** Requests whose bodies were fully received, in arrival order. */
  readonly requests: readonly GeminiHttpRequest[]
  /**
   * Stops accepting requests and closes existing connections.
   *
   * @returns The same promise on repeated calls. It resolves once the server closes.
   * @throws Rejects if closing the server fails.
   */
  readonly close: () => Promise<void>
}

/**
 * Writes a JSON response with the given HTTP status.
 *
 * @param response - Response to complete.
 * @param status - HTTP status code.
 * @param body - Value serialized with JSON.stringify.
 * @returns No value. The response is ended.
 */
export const respondJson = (response: ServerResponse, status: number, body: unknown): void => {
  response.writeHead(status, { 'content-type': 'application/json' })
  response.end(JSON.stringify(body))
}

/**
 * Starts a loopback HTTP server that records each request with its headers and body, then calls
 * the test's handler. The OS assigns the port.
 *
 * @param handler - Called after a request body has been fully read and recorded.
 * @returns The listening origin, the recorded requests, and an idempotent shutdown function.
 * @throws Rejects if the server cannot listen on a loopback port.
 */
export const createGeminiHttpServer = async (
  handler: GeminiHttpHandler,
): Promise<GeminiHttpServer> => {
  const requests: GeminiHttpRequest[] = []
  const server = createServer((request, response) => {
    text(request).then(
      (body) => {
        const recorded = {
          method: request.method,
          url: new URL(request.url ?? '/', baseUrl),
          headers: request.headers,
          body,
        }
        requests.push(recorded)
        handler(recorded, response)
      },
      // The client closed the connection before sending the whole body. Nothing is recorded.
      () => {
        request.destroy()
      },
    )
  })
  let closing: Promise<void> | undefined

  /**
   * Closes the server and all pending connections once.
   *
   * @returns The shared promise that settles when the server closes.
   * @throws Rejects with the server close error.
   */
  const close = (): Promise<void> => {
    closing ??= new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error)
        } else {
          resolve()
        }
      })
      // Release connections that are still waiting for a response after the server stops accepting new ones.
      server.closeAllConnections()
    })
    return closing
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', reject)
      resolve()
    })
  })

  const address = server.address()
  if (address === null || typeof address === 'string') {
    await close()
    throw new Error('Expected an IP address for the Gemini HTTP fixture.')
  }
  const baseUrl = `http://127.0.0.1:${address.port}`

  return { baseUrl, requests, close }
}
