import type { RequestListener } from 'node:http'

import { createApiThumbnails } from '#test/helpers/youtube'

import { YTF } from './youtube.ts'
import { createYoutubeHttpServer, type YoutubeHttpServer } from './youtubeHttpServer.ts'

/**
 * Serve fixture video metadata or an HTTP error for an SDK request.
 * Requests must include all four parts used by `createVideosListParams`. A batch containing `HTTP_403` receives 403.
 * `DEFAULT` is an ordinary video without live details. `LONG` differs from it only in its one-hour duration.
 * `MISSING` is omitted from the response. Unknown IDs receive 400.
 * Japanese localization is supplied for `hl=ja`. Other languages receive the default text.
 *
 * @param request - Incoming SDK request for one or more video IDs.
 * @param response - Receives the HTTP status and fixture body.
 * @returns No value.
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

  // This fixture reserves the ID for the HTTP error scenario.
  if (videoIds.includes(YTF.VIDEO_ID.HTTP_403)) {
    response.writeHead(403, { 'content-type': 'application/json' })
    response.end('{}')
    return
  }
  if (
    videoIds.some(
      (videoId) =>
        videoId !== YTF.VIDEO_ID.DEFAULT &&
        videoId !== YTF.VIDEO_ID.LONG &&
        videoId !== YTF.VIDEO_ID.MISSING,
    )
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
        .filter((videoId) => videoId !== YTF.VIDEO_ID.MISSING)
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
            duration: videoId === YTF.VIDEO_ID.LONG ? 'PT1H' : 'PT1M30S',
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

/**
 * Start the video fixture in the parent test.
 *
 * @returns The loopback endpoint for the child SDK, request log and shutdown function.
 * @throws Rejects if the loopback server cannot start.
 */
export const createYoutubeVideoHttpServer = (): Promise<YoutubeHttpServer> =>
  createYoutubeHttpServer(respondWithYoutubeVideo)
