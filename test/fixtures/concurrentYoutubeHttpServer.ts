import type { IncomingMessage, ServerResponse } from 'node:http'

import { createYoutubeHttpServer, type YoutubeHttpServer } from './youtubeHttpServer.ts'
import { respondWithYoutubeVideo } from './youtubeVideoHttpServer.ts'

/**
 * Start a local server that waits for two pending SDK requests before responding to either.
 * A disconnected request drops out of the waiting pair. Closing the fixture also releases pending connections.
 *
 * @returns The listening server, request log and shutdown function.
 * @throws Rejects if the loopback server cannot start.
 */
export const createConcurrentYoutubeHttpServer = (): Promise<YoutubeHttpServer> => {
  const waitingRequests = new Map<ServerResponse, IncomingMessage>()
  return createYoutubeHttpServer((request, response) => {
    waitingRequests.set(response, request)
    response.once('close', () => waitingRequests.delete(response))
    if (waitingRequests.size !== 2) {
      return
    }

    for (const [pendingResponse, pendingRequest] of waitingRequests) {
      waitingRequests.delete(pendingResponse)
      respondWithYoutubeVideo(pendingRequest, pendingResponse)
    }
  })
}
