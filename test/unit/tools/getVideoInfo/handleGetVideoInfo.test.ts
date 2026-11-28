import type { youtube_v3 } from '@googleapis/youtube'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { handleGetVideoInfo } from '#src/tools/getVideoInfo/handleGetVideoInfo'
import type { VideoResultItem } from '#src/tools/getVideoInfo/schema/structuredContentSchema'
import { normalizeVideoId } from '#src/videoId'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchVideos } from '#src/youtubeDataApi/videoInfo/fetchVideos'
import type { VideoMetadata, VideosRequest } from '#src/youtubeDataApi/videoInfo/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleGetVideoInfoSuite } from '#test/cases/unit/tools/getVideoInfo/handleGetVideoInfo'
import { YTF } from '#test/fixtures/youtube'
import { createVideoUrl } from '#test/helpers/youtube'

const cases = handleGetVideoInfoSuite.cases

// Stub normalization and retrieval independently to check how the tool returns each stage's outcome.
vi.mock('#src/videoId')
vi.mock('#src/youtubeDataApi/videoInfo/fetchVideos')

const normalizeVideoIdMock = vi.mocked(normalizeVideoId)
const fetchVideosMock = vi.mocked(fetchVideos)

const video = createVideoUrl({ format: 'shortened', startAtSeconds: 90 })
const videos = [{ video }]
const videoIds = [YTF.VIDEO_ID.DEFAULT]
const videosRequest: VideosRequest = { videoIds, includeDescription: true, includeTags: false }
const secondVideoId = 'abcdefghijk'
const description = 'A'.repeat(600)
const RETRIEVED_AT = '2026-10-30T00:00:00.000Z'

type FetchResult = Awaited<ReturnType<typeof fetchVideos>>

let youtubeClient: youtube_v3.Youtube
let videoInfo: VideoMetadata

/**
 * Apply the public defaults of a 500-character description and omitted tags when building
 * expectations.
 *
 * @param metadata - Parsed metadata from the video fixture.
 * @returns Expected public metadata with the shared retrieval timestamp.
 */
const toDefaultPublicInfo = ({
  videoId,
  title,
  channelId,
  channelTitle,
  publishedAt,
  durationSeconds,
  thumbnails,
  normalizedVideoUrl,
  statistics,
  hasManualCaptions,
  defaultLanguage,
  defaultAudioLanguage,
  liveStatus,
  liveStreamingDetails,
}: VideoMetadata) => ({
  videoId,
  title,
  channelId,
  channelTitle,
  publishedAt,
  durationSeconds,
  thumbnails,
  normalizedVideoUrl,
  statistics,
  hasManualCaptions,
  defaultLanguage,
  defaultAudioLanguage,
  liveStatus,
  liveStreamingDetails,
  description: description.slice(0, 500),
  descriptionTruncated: true,
  retrievedAt: RETRIEVED_AT,
})

beforeEach(() => {
  vi.resetAllMocks()
  // Freeze the clock to compare retrievedAt values.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(RETRIEVED_AT)
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  // Prevent YouTube traffic even if the code bypasses the lower-level mock.
  vi.spyOn(youtubeClient.videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })

  videoInfo = {
    videoId: YTF.VIDEO_ID.DEFAULT,
    title: 'Test video',
    channelId: 'test-channel-id',
    channelTitle: 'Test channel',
    description,
    publishedAt: '2026-01-02T03:04:05.000Z',
    durationSeconds: 3723,
    thumbnails: [
      { url: 'https://example.com/high.jpg', width: 480, height: 360 },
      { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
    ],
    normalizedVideoUrl: createVideoUrl(),
    statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
    hasManualCaptions: false,
    defaultLanguage: 'en',
    defaultAudioLanguage: 'en',
    liveStatus: 'none',
    liveStreamingDetails: { scheduledStartTime: null, actualStartTime: null, actualEndTime: null },
    tags: [],
  }

  normalizeVideoIdMock.mockReturnValue({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
  fetchVideosMock.mockResolvedValue({
    ok: true,
    data: new Map([[YTF.VIDEO_ID.DEFAULT, success(videoInfo)]]),
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/**
 * Expect a failed Result retaining the original retrieval AppError.
 *
 * @param result - Handler result to inspect.
 * @param error - Expected retrieval error instance.
 * @returns No value.
 * @throws Fails the assertion if the result does not retain that error.
 */
const expectFailure = (result: Result<VideoResultItem[]>, error: AppError): void => {
  expect(result).toEqual({ ok: false, error })
  expect(result.ok ? undefined : result.error).toBe(error)
}

/**
 * Expect the results array in the successful Result's data field.
 *
 * @param result - Handler result to inspect.
 * @param expectedOutput - Expected per-input results in order.
 * @returns No value.
 * @throws Fails the assertion if the successful data differs.
 */
const expectSuccess = (result: Result<VideoResultItem[]>, expectedOutput: unknown): void => {
  expect(result).toEqual({ ok: true, data: expectedOutput })
}

describe('handleGetVideoInfo', () => {
  // Return validated video information in a successful Result.
  it(caseTitle(cases.successfulOutput), async () => {
    const expectedVideoInfo = {
      videoId: YTF.VIDEO_ID.DEFAULT,
      title: 'Test video',
      channelId: 'test-channel-id',
      channelTitle: 'Test channel',
      description: 'A'.repeat(500),
      descriptionTruncated: true,
      publishedAt: '2026-01-02T03:04:05.000Z',
      durationSeconds: 3723,
      thumbnails: [
        { url: 'https://example.com/high.jpg', width: 480, height: 360 },
        { url: 'https://example.com/maxres.jpg', width: 1280, height: 720 },
      ],
      normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
      statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
      hasManualCaptions: false,
      defaultLanguage: 'en',
      defaultAudioLanguage: 'en',
      liveStatus: 'none',
      liveStreamingDetails: {
        scheduledStartTime: null,
        actualStartTime: null,
        actualEndTime: null,
      },
      retrievedAt: RETRIEVED_AT,
    }
    const originalVideoInfo = structuredClone(videoInfo)

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // Check the validated results array and one call to each processing stage.
    expectSuccess(result, [{ input: video, result: expectedVideoInfo, error: null }])

    expect(normalizeVideoIdMock).toHaveBeenCalledTimes(1)
    expect(normalizeVideoIdMock).toHaveBeenCalledWith(video)
    expect(fetchVideosMock).toHaveBeenCalledTimes(1)
    expect(fetchVideosMock).toHaveBeenCalledWith(videosRequest, youtubeClient, undefined)
    expect(fetchVideosMock.mock.calls[0]?.[1]).toBe(youtubeClient)

    // Check that constructing the response preserves the validated video information.
    expect(videoInfo).toEqual(originalVideoInfo)
  })

  // Preserve null for a missing publication date in the output.
  it(caseTitle(cases.nullPublicationDate), async () => {
    fetchVideosMock.mockResolvedValue({
      ok: true,
      data: new Map([[YTF.VIDEO_ID.DEFAULT, success({ ...videoInfo, publishedAt: null })]]),
    })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // Expect success with a null publication date.
    expectSuccess(result, [
      {
        input: video,
        result: { ...toDefaultPublicInfo(videoInfo), publishedAt: null },
        error: null,
      },
    ])
  })

  // If all inputs are malformed, skip retrieval and return their individual failures in a successful result.
  it(caseTitle(cases.normalizationFailure), async () => {
    const error = new AppError('INPUT_INVALID_VIDEO')
    normalizeVideoIdMock.mockReturnValue({ ok: false, error })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // Expose only the code and message per item and keep the request successful.
    expectSuccess(result, [
      {
        input: video,
        result: null,
        error: {
          code: 2001,
          message: 'Expected a YouTube video URL or an 11-character video ID.',
        },
      },
    ])
    expect(fetchVideosMock).not.toHaveBeenCalled()
  })

  // Fetch only valid inputs and preserve input order when other inputs are malformed.
  it(caseTitle(cases.partialInputFailure), async () => {
    const invalidInput = 'https://example.com/watch'
    const error = new AppError('INPUT_UNSUPPORTED_HOST')
    const secondVideoInfo = { ...videoInfo, videoId: secondVideoId, title: 'Second video' }
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: false, error })
      .mockReturnValueOnce({ ok: true, data: secondVideoId })
    // Reverse the Map order relative to the inputs to verify independence from API response order.
    fetchVideosMock.mockResolvedValue({
      ok: true,
      data: new Map([
        [secondVideoId, success(secondVideoInfo)],
        [YTF.VIDEO_ID.DEFAULT, success(videoInfo)],
      ]),
    })

    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: invalidInput }, { video: secondVideoId }] },
      youtubeClient,
    )

    expectSuccess(result, [
      { input: video, result: toDefaultPublicInfo(videoInfo), error: null },
      { input: invalidInput, result: null, error: { code: 2003, message: error.message } },
      { input: secondVideoId, result: toDefaultPublicInfo(secondVideoInfo), error: null },
    ])
    const expectedRequest = { ...videosRequest, videoIds: [YTF.VIDEO_ID.DEFAULT, secondVideoId] }
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
      expectedRequest,
      youtubeClient,
      undefined,
    )
  })

  // Fetch a repeated video once and return one result per input.
  it(caseTitle(cases.duplicateInputs), async () => {
    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: YTF.VIDEO_ID.DEFAULT }] },
      youtubeClient,
    )

    expectSuccess(result, [
      { input: video, result: toDefaultPublicInfo(videoInfo), error: null },
      { input: YTF.VIDEO_ID.DEFAULT, result: toDefaultPublicInfo(videoInfo), error: null },
    ])
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(videosRequest, youtubeClient, undefined)
  })

  // Apply local and shared options independently to each occurrence of the same video.
  it(caseTitle(cases.perInputOptions), async () => {
    fetchVideosMock.mockResolvedValue({
      ok: true,
      data: new Map([[YTF.VIDEO_ID.DEFAULT, success({ ...videoInfo, tags: ['music'] })]]),
    })

    const result = await handleGetVideoInfo(
      {
        videos: [
          { video, localOptions: { descriptionMaxChars: 3 } },
          { video: YTF.VIDEO_ID.DEFAULT, localOptions: { descriptionMaxChars: -1, tags: false } },
        ],
        globalOptions: { tags: true },
      },
      youtubeClient,
    )

    // Use the local limit and shared tags for the first input and full text without tags for the second.
    expectSuccess(result, [
      {
        input: video,
        result: {
          ...toDefaultPublicInfo(videoInfo),
          description: 'AAA',
          tags: ['music'],
        },
        error: null,
      },
      {
        input: YTF.VIDEO_ID.DEFAULT,
        result: { ...toDefaultPublicInfo(videoInfo), description, descriptionTruncated: false },
        error: null,
      },
    ])
    // Fetch the video once across option differences and request tags because the first input needs them.
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
      { ...videosRequest, includeTags: true },
      youtubeClient,
      undefined,
    )
  })

  // Build retrieval conditions from fetchable inputs and forward the shared preferred language.
  it(caseTitle(cases.fetchConditions), async () => {
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: false, error: new AppError('INPUT_INVALID_VIDEO') })

    await handleGetVideoInfo(
      {
        videos: [
          { video, localOptions: { descriptionMaxChars: 0 } },
          { video: 'not-a-valid-video', localOptions: { descriptionMaxChars: 10, tags: true } },
        ],
        globalOptions: { language: 'ja' },
      },
      youtubeClient,
    )

    // Exclude skipped inputs' settings from description and tag retrieval conditions.
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
      { videoIds, language: 'ja', includeDescription: false, includeTags: false },
      youtubeClient,
      undefined,
    )
  })

  // Return null for both result and error for an absent API item to distinguish it from an input failure.
  it(caseTitle(cases.missingVideo), async () => {
    fetchVideosMock.mockResolvedValue({ ok: true, data: new Map() })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    expectSuccess(result, [{ input: video, result: null, error: null }])
  })

  // Preserve other input results even if one API video contains an invalid field.
  it(caseTitle(cases.invalidVideoResponse), async () => {
    const error = new AppError('YOUTUBE_RESPONSE_INVALID', {
      params: {
        details: [{ path: '$.items.1.snippet.title', message: 'Expected a string or null' }],
      },
    })
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: true, data: secondVideoId })
      .mockReturnValueOnce({ ok: true, data: secondVideoId })
    fetchVideosMock.mockResolvedValue({
      ok: true,
      data: new Map<string, Result<VideoMetadata>>([
        [YTF.VIDEO_ID.DEFAULT, success(videoInfo)],
        [secondVideoId, { ok: false, error }],
      ]),
    })

    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: secondVideoId }, { video: secondVideoId }] },
      youtubeClient,
    )

    const invalidItem = {
      input: secondVideoId,
      result: null,
      error: { code: 3006, message: 'Invalid YouTube API response.' },
    }
    expectSuccess(result, [
      { input: video, result: toDefaultPublicInfo(videoInfo), error: null },
      invalidItem,
      invalidItem,
    ])
  })

  // Return a failed Result carrying the video retrieval error.
  it(caseTitle(cases.fetchFailure), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    fetchVideosMock.mockResolvedValue({ ok: false, error })

    const result = await handleGetVideoInfo({ videos }, youtubeClient)

    // Return the retrieval error with its original identity.
    expectFailure(result, error)
  })

  // Report retrieval failure for the whole request even if some inputs were malformed.
  it(caseTitle(cases.fetchFailureWithInvalidInput), async () => {
    const error = new AppError('YOUTUBE_NETWORK_ERROR')
    normalizeVideoIdMock
      .mockReturnValueOnce({ ok: true, data: YTF.VIDEO_ID.DEFAULT })
      .mockReturnValueOnce({ ok: false, error: new AppError('INPUT_INVALID_VIDEO') })
    fetchVideosMock.mockResolvedValue({ ok: false, error })

    const result = await handleGetVideoInfo(
      { videos: [{ video }, { video: 'not-a-valid-video' }] },
      youtubeClient,
    )

    expectFailure(result, error)
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(videosRequest, youtubeClient, undefined)
  })

  // Propagate unexpected normalization exceptions unchanged.
  it(caseTitle(cases.normalizationException), async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    normalizeVideoIdMock.mockImplementation(() => {
      throw cause
    })

    // runTool converts unexpected errors for clients. Reject with the original exception and skip retrieval.
    await expect(handleGetVideoInfo({ videos }, youtubeClient)).rejects.toBe(cause)
    expect(fetchVideosMock).not.toHaveBeenCalled()
  })

  // Propagate unexpected retrieval rejections unchanged.
  it(caseTitle(cases.fetchRejection), async () => {
    const cause = new Error(`Private error with API key: ${YTF.API_KEY.DUMMY}`)
    fetchVideosMock.mockRejectedValue(cause)

    await expect(handleGetVideoInfo({ videos }, youtubeClient)).rejects.toBe(cause)
  })

  // Forward the request signal to the retrieval operation.
  it(caseTitle(cases.requestSignal), async () => {
    const controller = new AbortController()

    await handleGetVideoInfo({ videos }, youtubeClient, controller.signal)

    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(
      videosRequest,
      youtubeClient,
      controller.signal,
    )
    expect(fetchVideosMock.mock.calls[0]?.[2]).toBe(controller.signal)
  })

  // After retrieval, reject a canceled request regardless of whether retrieval succeeded.
  it.each(
    caseRows(cases.abortedAfterFetch, {
      /**
       * Simulates successful retrieval of the default video.
       *
       * @returns A successful batch result containing its metadata.
       */
      fetchSuccess: (): FetchResult =>
        success(new Map([[YTF.VIDEO_ID.DEFAULT, success(videoInfo)]])),
      /**
       * Simulates a transport failure during retrieval.
       *
       * @returns A failed result containing a network error.
       */
      fetchFailure: (): FetchResult => ({
        ok: false,
        error: new AppError('YOUTUBE_NETWORK_ERROR'),
      }),
    }),
  )('$name', async ({ data: createFetchResult }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    // Cancel the pending request before delivering its retrieval result.
    fetchVideosMock.mockImplementation(() => {
      controller.abort(reason)
      return Promise.resolve(createFetchResult())
    })

    await expect(handleGetVideoInfo({ videos }, youtubeClient, controller.signal)).rejects.toBe(
      reason,
    )
  })
})
