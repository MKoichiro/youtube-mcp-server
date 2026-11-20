import type { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'
import { fetchVideos } from '#src/youtubeDataApi/videoInfo/fetchVideos'
import { parseVideosResponse } from '#src/youtubeDataApi/videoInfo/parseVideosResponse'
import type { VideoMetadata, VideosRequest } from '#src/youtubeDataApi/videoInfo/types'
import { caseTitle } from '#test/cases/helpers'
import { fetchVideosSuite } from '#test/cases/unit/youtubeDataApi/videoInfo/fetchVideos'
import { YTF } from '#test/fixtures/youtube'
import { createVideoUrl } from '#test/helpers/youtube'

const cases = fetchVideosSuite.cases

// ログの記録先だけを mock にする．
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

// 下位の通信・検証を置き換え，fetchVideos が結果をどう受け渡すかを分離して確認する．
vi.mock('#src/youtubeDataApi/requestYoutubeApi')
vi.mock('#src/youtubeDataApi/videoInfo/parseVideosResponse')

const requestYoutubeApiMock = vi.mocked(requestYoutubeApi)
const parseVideosResponseMock = vi.mocked(parseVideosResponse)

// 実クライアントの videos オブジェクトを，今回使う stream 呼び出しの型で参照する．
type StreamList = (
  params: youtube_v3.Params$Resource$Videos$List,
  options: StreamMethodOptions,
) => Promise<{ status: number; data: Readable | string }>

const secondVideoId = 'abcdefghijk'
const thirdVideoId = 'ABCDEFGHIJK'
const videosRequest: VideosRequest = {
  videoIds: [YTF.VIDEO_ID.DEFAULT, secondVideoId, thirdVideoId],
  includeDescription: true,
  includeTags: false,
}
const responseData = {
  items: [{ id: YTF.VIDEO_ID.DEFAULT }, { id: secondVideoId }, { id: thirdVideoId }],
}

let youtubeClient: youtube_v3.Youtube
let listSpy: MockInstance<StreamList>
let videoInfo: VideoMetadata

beforeEach(() => {
  vi.resetAllMocks()
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  const videos: { list: StreamList } = youtubeClient.videos
  // 下位処理の mock を迂回しても，実際の YouTube API へ通信しない．
  listSpy = vi.spyOn(videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })

  videoInfo = {
    videoId: YTF.VIDEO_ID.DEFAULT,
    title: 'Test video',
    channelId: 'test-channel-id',
    channelTitle: 'Test channel',
    description: 'Test description.',
    publishedAt: '2026-01-02T03:04:05.000Z',
    durationSeconds: 3723,
    thumbnails: [{ url: 'https://example.com/high.jpg', width: 480, height: 360 }],
    normalizedVideoUrl: createVideoUrl(),
    statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
    hasManualCaptions: false,
    defaultLanguage: 'en',
    defaultAudioLanguage: 'en',
    liveStatus: 'none',
    liveStreamingDetails: { scheduledStartTime: null, actualStartTime: null, actualEndTime: null },
    tags: [],
  }

  requestYoutubeApiMock.mockResolvedValue({ ok: true, data: responseData })
})

afterEach(() => {
  vi.restoreAllMocks()
})

/** どのレベルのログも記録していないことを確認する． */
const expectNoLogs = (): void => {
  for (const method of Object.values(logger)) {
    expect(method).not.toHaveBeenCalled()
  }
}

describe('fetchVideos', () => {
  // 正常：取得した JSON を検証へ渡し，検証結果を作り直さずに返す．
  it(caseTitle(cases.success), async () => {
    const parseResult: Result<ReadonlyMap<string, Result<VideoMetadata>>> = success(
      new Map([[YTF.VIDEO_ID.DEFAULT, success(videoInfo)]]),
    )
    parseVideosResponseMock.mockReturnValue(parseResult)
    const requestSignal = new AbortController().signal

    const result = await fetchVideos(videosRequest, youtubeClient, requestSignal)

    expect(result).toBe(parseResult)
    // 通信には API を呼ぶ関数と signal を，検証には取得した JSON と同じ取得条件を一度ずつ渡す．
    expect(requestYoutubeApiMock).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      requestSignal,
    )
    expect(requestYoutubeApiMock.mock.calls[0]?.[1]).toBe(requestSignal)
    expect(parseVideosResponseMock).toHaveBeenCalledExactlyOnceWith(responseData, videosRequest)
    expectNoLogs()
  })

  // 正常：API を呼ぶ関数は，取得条件から作ったパラメーターと受け取ったオプションで videos.list を呼ぶ．
  it(caseTitle(cases.requestParameters), async () => {
    parseVideosResponseMock.mockReturnValue(success(new Map()))
    const requestedIds = Object.freeze([YTF.VIDEO_ID.DEFAULT, secondVideoId])

    await fetchVideos({ ...videosRequest, videoIds: requestedIds }, youtubeClient)

    // requestYoutubeApi に渡された関数を，共通オプションの代わりの値で呼んで確かめる．
    const call = requestYoutubeApiMock.mock.calls[0]?.[0]
    const options: StreamMethodOptions = { responseType: 'stream', retry: false }
    const response = { status: 200, data: '' }
    listSpy.mockResolvedValue(response)
    await expect(call?.(options)).resolves.toBe(response)

    expect(listSpy).toHaveBeenCalledExactlyOnceWith(
      {
        id: requestedIds,
        part: ['snippet', 'contentDetails', 'statistics', 'liveStreamingDetails'],
      },
      options,
    )
    expect(listSpy.mock.calls[0]?.[1]).toBe(options)
    // SDK へは元配列を共有せずコピーを渡し，呼び出し元の ID 一覧を保護する．
    expect(listSpy.mock.calls[0]?.[0].id).not.toBe(requestedIds)
    expect(requestedIds).toEqual([YTF.VIDEO_ID.DEFAULT, secondVideoId])
  })

  // 異常：空の ID 配列は，API を呼ばずにパラメーター作成の RangeError をそのまま伝える．
  it(caseTitle(cases.emptyVideoIds), async () => {
    await expect(
      fetchVideos({ ...videosRequest, videoIds: [] }, youtubeClient),
    ).rejects.toBeInstanceOf(RangeError)

    expect(requestYoutubeApiMock).not.toHaveBeenCalled()
    expect(listSpy).not.toHaveBeenCalled()
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectNoLogs()
  })

  // 異常：取得の失敗は，検証せずにそのまま返す．
  it(caseTitle(cases.fetchFailure), async () => {
    const fetchResult = failure('YOUTUBE_NETWORK_ERROR')
    requestYoutubeApiMock.mockResolvedValue(fetchResult)

    const result = await fetchVideos(videosRequest, youtubeClient)

    expect(result).toBe(fetchResult)
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectNoLogs()
  })

  // 異常：応答全体の不正は，詳細を持つ失敗をそのまま返し，記録は呼び出し元に任せる．
  it(caseTitle(cases.parseFailure), async () => {
    const parseResult = failure('YOUTUBE_RESPONSE_INVALID', {
      params: { details: [{ path: '$.items', message: 'Expected an array' }] },
    })
    parseVideosResponseMock.mockReturnValue(parseResult)

    const result = await fetchVideos(videosRequest, youtubeClient)

    expect(result).toBe(parseResult)
    expectNoLogs()
  })

  // 準正常：項目が不正な動画だけを，元のエラーとともに動画ごとに一度記録する．
  it(caseTitle(cases.invalidItemLog), async () => {
    const secondError = new AppError('YOUTUBE_RESPONSE_INVALID', {
      params: {
        details: [{ path: '$.items.1.snippet.title', message: 'Expected a string or null' }],
      },
    })
    const thirdError = new AppError('YOUTUBE_RESPONSE_INVALID', {
      params: {
        details: [{ path: '$.items.2.contentDetails.duration', message: 'Invalid duration' }],
      },
    })
    const parseResult: Result<ReadonlyMap<string, Result<VideoMetadata>>> = success(
      new Map<string, Result<VideoMetadata>>([
        [YTF.VIDEO_ID.DEFAULT, success(videoInfo)],
        [secondVideoId, { ok: false, error: secondError }],
        [thirdVideoId, { ok: false, error: thirdError }],
      ]),
    )
    parseVideosResponseMock.mockReturnValue(parseResult)

    const result = await fetchVideos(videosRequest, youtubeClient)

    expect(result).toBe(parseResult)
    expect(vi.mocked(logger.warn).mock.calls).toEqual([
      ['youtube.response.item_invalid', { error: secondError }],
      ['youtube.response.item_invalid', { error: thirdError }],
    ])
    expect(vi.mocked(logger.warn).mock.calls[0]?.[1]?.error).toBe(secondError)
    expect(vi.mocked(logger.warn).mock.calls[1]?.[1]?.error).toBe(thirdError)
    expect(logger.debug).not.toHaveBeenCalled()
    expect(logger.info).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  // 異常：検証中の想定外の例外は変換せずに伝え，公開用への変換は呼び出し元に任せる．
  it(caseTitle(cases.parseException), async () => {
    const cause = new Error('Private parser details')
    parseVideosResponseMock.mockImplementation(() => {
      throw cause
    })

    await expect(fetchVideos(videosRequest, youtubeClient)).rejects.toBe(cause)

    expectNoLogs()
  })

  // 中止：取得の完了後に中止されていれば，取得結果を検証せずに中止理由で拒否する．
  it(caseTitle(cases.completedFetch), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    requestYoutubeApiMock.mockImplementation(() => {
      // データ自体は取得できていても，fetchVideos の await 復帰時には中止済み．
      controller.abort(reason)
      return Promise.resolve({ ok: true, data: responseData })
    })

    await expect(fetchVideos(videosRequest, youtubeClient, controller.signal)).rejects.toBe(reason)

    expect(requestYoutubeApiMock).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      controller.signal,
    )
    expect(requestYoutubeApiMock.mock.calls[0]?.[1]).toBe(controller.signal)
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectNoLogs()
  })
})
