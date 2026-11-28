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

// Mock only the log destination.
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

// Stub network and validation separately to isolate how fetchVideos propagates their results.
vi.mock('#src/youtubeDataApi/requestYoutubeApi')
vi.mock('#src/youtubeDataApi/videoInfo/parseVideosResponse')

const requestYoutubeApiMock = vi.mocked(requestYoutubeApi)
const parseVideosResponseMock = vi.mocked(parseVideosResponse)

/**
 * Access the SDK client's videos object with the stream call signature used here.
 *
 * @param params - Method-specific parameters for the list request.
 * @param options - Streaming and cancellation options supplied by the request wrapper.
 * @returns A promise resolving to the SDK response status and body.
 * @throws Rejects if the SDK call fails.
 */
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
  // Prevent YouTube traffic even if the code bypasses the lower-level mock.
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

/**
 * Assert that every log level stayed silent.
 *
 * @returns No value.
 * @throws Fails if a log method was called.
 */
const expectNoLogs = (): void => {
  for (const method of Object.values(logger)) {
    expect(method).not.toHaveBeenCalled()
  }
}

describe('fetchVideos', () => {
  // Pass the fetched JSON to validation and preserve the validation result's identity.
  it(caseTitle(cases.success), async () => {
    const parseResult: Result<ReadonlyMap<string, Result<VideoMetadata>>> = success(
      new Map([[YTF.VIDEO_ID.DEFAULT, success(videoInfo)]]),
    )
    parseVideosResponseMock.mockReturnValue(parseResult)
    const requestSignal = new AbortController().signal

    const result = await fetchVideos(videosRequest, youtubeClient, requestSignal)

    expect(result).toBe(parseResult)
    // Pass the call and signal to transport and the fetched JSON and original conditions to validation once each.
    expect(requestYoutubeApiMock).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
      requestSignal,
    )
    expect(requestYoutubeApiMock.mock.calls[0]?.[1]).toBe(requestSignal)
    expect(parseVideosResponseMock).toHaveBeenCalledExactlyOnceWith(responseData, videosRequest)
    expectNoLogs()
  })

  // Have the API callback call videos.list with the generated parameters and supplied options.
  it(caseTitle(cases.requestParameters), async () => {
    parseVideosResponseMock.mockReturnValue(success(new Map()))
    const requestedIds = Object.freeze([YTF.VIDEO_ID.DEFAULT, secondVideoId])

    await fetchVideos({ ...videosRequest, videoIds: requestedIds }, youtubeClient)

    // Invoke the callback supplied to requestYoutubeApi with alternative options to check propagation.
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
    // Pass the SDK a copy of the caller's ID array to protect the original.
    expect(listSpy.mock.calls[0]?.[0].id).not.toBe(requestedIds)
    expect(requestedIds).toEqual([YTF.VIDEO_ID.DEFAULT, secondVideoId])
  })

  // Propagate the parameter builder's RangeError for an empty ID array before calling the API.
  it(caseTitle(cases.emptyVideoIds), async () => {
    await expect(
      fetchVideos({ ...videosRequest, videoIds: [] }, youtubeClient),
    ).rejects.toBeInstanceOf(RangeError)

    expect(requestYoutubeApiMock).not.toHaveBeenCalled()
    expect(listSpy).not.toHaveBeenCalled()
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectNoLogs()
  })

  // Return retrieval failure unchanged without validation.
  it(caseTitle(cases.fetchFailure), async () => {
    const fetchResult = failure('YOUTUBE_NETWORK_ERROR')
    requestYoutubeApiMock.mockResolvedValue(fetchResult)

    const result = await fetchVideos(videosRequest, youtubeClient)

    expect(result).toBe(fetchResult)
    expect(parseVideosResponseMock).not.toHaveBeenCalled()
    expectNoLogs()
  })

  // Propagate response-wide validation failures with details and leave logging to the caller.
  it(caseTitle(cases.parseFailure), async () => {
    const parseResult = failure('YOUTUBE_RESPONSE_INVALID', {
      params: { details: [{ path: '$.items', message: 'Expected an array' }] },
    })
    parseVideosResponseMock.mockReturnValue(parseResult)

    const result = await fetchVideos(videosRequest, youtubeClient)

    expect(result).toBe(parseResult)
    expectNoLogs()
  })

  // Log each video with invalid fields once using its original error.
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

  // Propagate unexpected validation exceptions for public error conversion by the caller.
  it(caseTitle(cases.parseException), async () => {
    const cause = new Error('Private parser details')
    parseVideosResponseMock.mockImplementation(() => {
      throw cause
    })

    await expect(fetchVideos(videosRequest, youtubeClient)).rejects.toBe(cause)

    expectNoLogs()
  })

  // Reject with the cancellation reason and skip validation if cancellation follows retrieval.
  it(caseTitle(cases.completedFetch), async () => {
    const controller = new AbortController()
    const reason = 'private-cancellation-reason'
    requestYoutubeApiMock.mockImplementation(() => {
      // Complete retrieval before fetchVideos resumes from await with its signal already canceled.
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
