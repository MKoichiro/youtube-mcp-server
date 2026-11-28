import { createServer, type RequestListener } from 'node:http'

/** Request received by the fixture HTTP server. */
export type YoutubeHttpRequest = {
  /** HTTP method observed by Node.js. */
  method: string | undefined
  /** Request URL resolved against the fixture's listening address. */
  url: URL
}

/** Local HTTP server used as the SDK's endpoint. */
export type YoutubeHttpServer = {
  /** Loopback URL with a trailing slash for the SDK's `rootUrl`. */
  rootUrl: string
  /** Requests in arrival order. */
  requests: readonly YoutubeHttpRequest[]
  /**
   * Stop accepting requests and close existing connections.
   *
   * @returns The same promise on repeated calls. It resolves once the server closes.
   * @throws Rejects if closing the server fails.
   */
  close: () => Promise<void>
}

/**
 * Start a loopback HTTP server that records requests before calling the test's handler.
 * The OS assigns the port. The handler controls when to respond and which body to return.
 *
 * @param handler - Node.js request listener called synchronously after a request is recorded.
 * @returns The listening URL, recorded requests and an idempotent shutdown function.
 * @throws Rejects if the server cannot listen on a loopback port.
 */
export const createYoutubeHttpServer = async (
  handler: RequestListener,
): Promise<YoutubeHttpServer> => {
  const requests: YoutubeHttpRequest[] = []
  const server = createServer((request, response) => {
    requests.push({
      method: request.method,
      url: new URL(request.url ?? '/', rootUrl),
    })
    handler(request, response)
  })
  let closing: Promise<void> | undefined

  /**
   * Close the server and all pending connections once.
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
      // Release connections that are still waiting for a response body after the server stops accepting new ones.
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
    throw new Error('Expected an IP address for the YouTube HTTP fixture.')
  }
  const rootUrl = `http://127.0.0.1:${address.port}/`

  return { rootUrl, requests, close }
}
