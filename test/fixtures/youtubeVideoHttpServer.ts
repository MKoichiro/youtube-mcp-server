import type { RequestListener } from 'node:http'

import { createApiThumbnails } from '#test/helpers/youtube'

import { YTF } from './youtube.ts'
import { createYoutubeHttpServer, type YoutubeHttpServer } from './youtubeHttpServer.ts'

/**
 * E2E で使う動画情報または HTTP 403 を，実 SDK からの HTTP 要求へ返す．
 *
 * @remarks
 * 一回の要求で複数の id を受け付ける．HTTP_403 を含む要求は全体を 403 とする．
 * part は，createVideosListParams が要求する 4 つがそろっている場合だけ受け付ける．
 * DEFAULT は配信ではない通常の動画として，liveStreamingDetails を含めずに返す．
 * MISSING は items へ含めず，API が動画を返さない場合を再現する．
 * その他の未知の ID は，テストの誤りとして 400 を返す．
 * 実 API と同じく，hl に翻訳があれば localized へ入れ，なければ既定言語の内容を入れる．
 * 翻訳があるのは hl が ja の場合だけとする．
 */
export const respondWithYoutubeVideo: RequestListener = (request, response) => {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  const parts = url.searchParams.getAll('part').sort().join(',')
  const videoIds = url.searchParams.getAll('id')
  if (
    request.method !== 'GET' ||
    url.pathname !== '/youtube/v3/videos' ||
    url.searchParams.getAll('key').length !== 1 ||
    url.searchParams.get('key') !== YTF.API_KEY.DUMMY ||
    videoIds.length === 0 ||
    parts !== 'contentDetails,liveStreamingDetails,snippet,statistics'
  ) {
    response.writeHead(400)
    response.end('Unexpected request in the E2E fixture.')
    return
  }

  // この ID は，このテスト内だけで HTTP エラーのシナリオに割り当てる．
  if (videoIds.includes(YTF.VIDEO_ID.HTTP_403)) {
    response.writeHead(403, { 'content-type': 'application/json' })
    response.end('{}')
    return
  }
  if (
    videoIds.some((videoId) => videoId !== YTF.VIDEO_ID.DEFAULT && videoId !== YTF.VIDEO_ID.MISSING)
  ) {
    response.writeHead(400)
    response.end('Unexpected video ID in the E2E fixture.')
    return
  }

  const localized =
    url.searchParams.get('hl') === 'ja'
      ? { title: 'E2E 動画', description: 'E2E の説明文．' }
      : { title: 'E2E video', description: 'E2E description.' }

  response.writeHead(200, { 'content-type': 'application/json' })
  response.end(
    JSON.stringify({
      items: videoIds
        .filter((videoId) => videoId === YTF.VIDEO_ID.DEFAULT)
        .map((videoId) => ({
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
            tags: ['e2e-tag'],
            localized,
            defaultLanguage: 'en',
            defaultAudioLanguage: 'en',
            liveBroadcastContent: 'none',
          },
          contentDetails: {
            duration: 'PT1M30S',
            caption: 'false',
          },
          statistics: {
            viewCount: '12345',
            likeCount: '678',
            commentCount: '90',
          },
        })),
    }),
  )
}

/** 親テストで起動し，子プロセスの SDK が使う rootUrl と終了関数を返す． */
export const createYoutubeVideoHttpServer = (): Promise<YoutubeHttpServer> =>
  createYoutubeHttpServer(respondWithYoutubeVideo)
