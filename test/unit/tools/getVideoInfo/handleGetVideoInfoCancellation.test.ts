import type { youtube_v3 } from '@googleapis/youtube'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { handleGetVideoInfo } from '#src/tools/getVideoInfo/handleGetVideoInfo'
import { normalizeVideoId } from '#src/videoId'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchVideoResponseBody } from '#src/youtubeDataApi/fetchVideoResponseBody'
import { parseVideosResponse } from '#src/youtubeDataApi/videos/parseVideosResponse'
import type { VideosRequest } from '#src/youtubeDataApi/videos/types'
import { caseTitle } from '#test/cases/helpers'
import { handleGetVideoInfoCancellationSuite } from '#test/cases/unit/tools/getVideoInfo/handleGetVideoInfoCancellation'
import { YTF } from '#test/fixtures/youtube'

const cases = handleGetVideoInfoCancellationSuite.cases

// ログ文脈は実物を使い，記録先だけを置き換える．
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock('#src/videoId')
vi.mock('#src/youtubeDataApi/fetchVideoResponseBody')
vi.mock('#src/youtubeDataApi/videos/parseVideosResponse')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideoResponseBodyMock = vi.mocked(fetchVideoResponseBody)
const parseVideosResponseMock = vi.mocked(parseVideosResponse)

const videos = [{ video: YTF.VIDEO_ID.DEFAULT }]
const videosRequest: VideosRequest = {
  videoIds: [YTF.VIDEO_ID.DEFAULT],
  includeDescription: true,
  includeTags: false,
}
const responseData = { items: [{ id: YTF.VIDEO_ID.DEFAULT }] }
let youtubeClient: youtube_v3.Youtube

beforeEach(() => {
  vi.resetAllMocks()
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  // 取得関数は mock にするが，SDK へ直接進む誤実装でも実通信を始めない．
  vi.spyOn(youtubeClient.videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })
  normalizeVideoIdMock.mockReturnValue({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  fetchVideoResponseBodyMock.mockResolvedValue({
    ok: true,
    data: responseData,
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

/** 中止は一度だけ info で記録し，エラーや理由をログ項目へ渡さない． */
const expectCancelled = (): void => {
  expect(vi.mocked(logger.debug).mock.calls).toEqual([['tool.started']])
  expect(vi.mocked(logger.info).mock.calls).toEqual([
    [
      'tool.completed',
      {
        outcome: 'cancelled',
        durationMs: expect.any(Number) as unknown,
      },
    ],
  ])
  expect(logger.warn).not.toHaveBeenCalled()
  expect(logger.error).not.toHaveBeenCalled()
}

describe('handleGetVideoInfo cancellation', () => {
  it(caseTitle(cases.preCancelled), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    controller.abort(reason)

    await expect(handleGetVideoInfo({ videos }, youtubeClient, controller.signal)).rejects.toBe(
      reason,
    )

    expect(normalizeVideoIdMock).not.toHaveBeenCalled()
    expect(fetchVideoResponseBodyMock).not.toHaveBeenCalled()
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectCancelled()
  })

  it(caseTitle(cases.pendingFetch), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'

    const pendingFetch = new Promise<never>((_resolve, reject) => {
      controller.signal.addEventListener(
        'abort',
        () => reject(new Error('private-fetch-rejection')),
        { once: true },
      )
    })
    fetchVideoResponseBodyMock.mockReturnValue(pendingFetch)

    const pending = handleGetVideoInfo({ videos }, youtubeClient, controller.signal)
    const rejected = expect(pending).rejects.toBe(reason)

    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      videosRequest,
      youtubeClient,
      controller.signal,
    )

    expect(fetchVideoResponseBodyMock.mock.calls[0]?.[1]).toBe(youtubeClient)
    expect(fetchVideoResponseBodyMock.mock.calls[0]?.[2]).toBe(controller.signal)

    controller.abort(reason)

    await rejected
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectCancelled()
  })

  it(caseTitle(cases.completedFetch), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'

    fetchVideoResponseBodyMock.mockImplementation(() => {
      // データ自体は取得できていても，Tool の await 復帰時には中止済み．
      controller.abort(reason)
      return Promise.resolve({ ok: true, data: responseData })
    })

    await expect(handleGetVideoInfo({ videos }, youtubeClient, controller.signal)).rejects.toBe(
      reason,
    )

    expect(fetchVideoResponseBodyMock).toHaveBeenCalledExactlyOnceWith(
      videosRequest,
      youtubeClient,
      controller.signal,
    )
    expect(fetchVideoResponseBodyMock.mock.calls[0]?.[1]).toBe(youtubeClient)
    expect(fetchVideoResponseBodyMock.mock.calls[0]?.[2]).toBe(controller.signal)
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectCancelled()
  })
})
