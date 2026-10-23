import { createApiThumbnails } from '#test/helpers/youtube'

import { YTF } from './youtube.ts'

// --import でサーバーの起動前に読み込み，子プロセス内の fetch を置き換える．
globalThis.fetch = (input, init) => {
  const request = new Request(input, init)
  const url = new URL(request.url)

  if (
    request.method !== 'GET' ||
    url.origin !== 'https://www.googleapis.com' ||
    url.pathname !== '/youtube/v3/videos' ||
    url.searchParams.get('key') !== YTF.API_KEY.DUMMY
  ) {
    throw new Error('Unexpected request in the E2E fixture.')
  }

  const videoId = url.searchParams.get('id')

  // この ID は，このテスト内だけで HTTP エラーのシナリオに割り当てる．
  if (videoId === YTF.VIDEO_ID.HTTP_403) {
    return Promise.resolve(new Response('{}', { status: 403, statusText: 'Forbidden' }))
  }

  if (videoId !== YTF.VIDEO_ID.DEFAULT) {
    throw new Error('Unexpected video ID in the E2E fixture.')
  }

  return Promise.resolve(
    Response.json({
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

export {}
