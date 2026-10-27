import type { RequestListener } from 'node:http'

import { createApiThumbnails } from '#test/helpers/youtube'

import { YTF } from './youtube.ts'
import { createYoutubeHttpServer, type YoutubeHttpServer } from './youtubeHttpServer.ts'

/** E2E で使う動画情報または HTTP 403 を，実 SDK からの HTTP 要求へ返す． */
export const respondWithYoutubeVideo: RequestListener = (request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  const parts = url.searchParams.getAll('part').sort()
  if (
    request.method !== 'GET' ||
    url.pathname !== '/youtube/v3/videos' ||
    url.searchParams.getAll('key').length !== 1 ||
    url.searchParams.get('key') !== YTF.API_KEY.DUMMY ||
    url.searchParams.getAll('id').length !== 1 ||
    parts.length !== 2 ||
    parts[0] !== 'contentDetails' ||
    parts[1] !== 'snippet'
  ) {
    response.writeHead(400)
    response.end('Unexpected request in the E2E fixture.')
    return
  }

  const videoId = url.searchParams.get('id')
  // この ID は，このテスト内だけで HTTP エラーのシナリオに割り当てる．
  if (videoId === YTF.VIDEO_ID.HTTP_403) {
    response.writeHead(403, { 'content-type': 'application/json' })
    response.end('{}')
    return
  }
  if (videoId !== YTF.VIDEO_ID.DEFAULT) {
    response.writeHead(400)
    response.end('Unexpected video ID in the E2E fixture.')
    return
  }

  response.writeHead(200, { 'content-type': 'application/json' })
  response.end(
    JSON.stringify({
      items: [
        {
          id: videoId,
          snippet: {
            title: 'E2E video',
            channelId: 'test-channel-id',
            channelTitle: 'E2E channel',
            description: 'E2E description.',
            publishedAt: YTF.PUBLISHED_AT.DEFAULT,
            thumbnails: {
              default: createApiThumbnails().default,
            },
          },
          contentDetails: {
            duration: 'PT1M30S',
          },
        },
      ],
    }),
  )
}

/** 親テストで起動し，子プロセスの SDK が使う rootUrl と終了関数を返す． */
export const createYoutubeVideoHttpServer = (): Promise<YoutubeHttpServer> =>
  createYoutubeHttpServer(respondWithYoutubeVideo)
