import type { IncomingMessage, ServerResponse } from 'node:http'

import { createYoutubeHttpServer, type YoutubeHttpServer } from './youtubeHttpServer.ts'
import { respondWithYoutubeVideo } from './youtubeVideoHttpServer.ts'

/**
 * 2 件の HTTP 要求が到達するまで，どちらの応答も返さない E2E 用サーバーを起動する．
 *
 * @remarks
 * 接続が先に閉じた要求は待機対象から外す．
 * 返された close は，応答待ちの接続も解放して終了を待つ．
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
