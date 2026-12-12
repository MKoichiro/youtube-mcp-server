import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import {
  type AnalyzeVideoDependencies,
  handleAnalyzeVideo,
} from '#src/tools/analyzeVideo/handleAnalyzeVideo'
import type { AnalyzeVideoInput } from '#src/tools/analyzeVideo/schema/inputSchema'
import type { VideoAnalysis, VideoAnalyzer } from '#src/videoAnalysis'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchVideos } from '#src/youtubeDataApi/videoInfo/fetchVideos'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleAnalyzeVideoSuite } from '#test/cases/unit/tools/analyzeVideo/handleAnalyzeVideo'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'
import { createVideoUrl } from '#test/helpers/youtube'

// Stub retrieval to control the video length without YouTube traffic.
vi.mock('#src/youtubeDataApi/videoInfo/fetchVideos')

const cases = handleAnalyzeVideoSuite.cases
const fetchVideosMock = vi.mocked(fetchVideos)
const videoId = YTF.VIDEO_ID.DEFAULT
const question = 'When does the diagram appear?'
const model = 'gemini-test-model'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const videosRequest = { videoIds: [videoId], includeDescription: false, includeTags: false }
const insideScene = { startSeconds: 760, endSeconds: 795, description: 'A slide shows a diagram.' }
const outsideScene = { startSeconds: 1_600, endSeconds: 1_620, description: 'The diagram again.' }

type FetchResult = Awaited<ReturnType<typeof fetchVideos>>

let analyze: ReturnType<typeof vi.fn<VideoAnalyzer['analyze']>>
let dependencies: AnalyzeVideoDependencies

/**
 * Builds parsed metadata for the fixture video with the given length.
 *
 * @param durationSeconds - Video length in seconds, or null when YouTube reports none.
 * @returns Metadata whose other fields are fixed values.
 */
const videoMetadata = (durationSeconds: number | null): VideoMetadata => ({
  videoId,
  title: 'Test video',
  channelId: 'test-channel-id',
  channelTitle: 'Test channel',
  publishedAt: '2026-01-02T03:04:05.000Z',
  durationSeconds,
  thumbnails: [],
  normalizedVideoUrl: createVideoUrl(),
  statistics: { viewCount: null, likeCount: null, commentCount: null },
  hasManualCaptions: false,
  defaultLanguage: null,
  defaultAudioLanguage: null,
  liveStatus: 'none',
  liveStreamingDetails: { scheduledStartTime: null, actualStartTime: null, actualEndTime: null },
  description: null,
  tags: [],
})

/**
 * Builds a successful retrieval with one entry for the fixture video.
 *
 * @param entry - Result for the fixture video.
 * @returns The retrieval result keyed by the video ID.
 */
const fetchedVideo = (entry: Result<VideoMetadata>): FetchResult =>
  success(new Map([[videoId, entry]]))

/**
 * Creates an analysis promise that the test settles later, recording the signal it receives.
 *
 * @returns The signal passed to the analyzer, read after the call.
 */
const pendingAnalysis = () => {
  const received: { signal?: AbortSignal } = {}
  analyze.mockImplementation((_request, signal) => {
    received.signal = signal
    return new Promise<Result<VideoAnalysis>>(() => {})
  })
  return received
}

beforeEach(() => {
  vi.resetAllMocks()
  // Prevent YouTube traffic even if the code bypasses the retrieval mock.
  vi.spyOn(youtubeClient.videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })
  analyze = vi.fn<VideoAnalyzer['analyze']>()
  dependencies = { youtubeClient, videoAnalysis: { analyzer: { analyze }, model } }
  fetchVideosMock.mockResolvedValue(fetchedVideo(success(videoMetadata(3_600))))
  analyze.mockResolvedValue(success({ answer: 'At 12:40.', evidence: [insideScene, outsideScene] }))
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('handleAnalyzeVideo', () => {
  it(caseTitle(cases.analyzed), async () => {
    const signal = new AbortController().signal
    const input: AnalyzeVideoInput = {
      video: createVideoUrl({ format: 'shortened' }),
      question,
      startSeconds: 600,
    }

    const result = await handleAnalyzeVideo(input, dependencies, signal)

    expect(result).toStrictEqual(
      success({
        videoId,
        answer: 'At 12:40.',
        evidence: [insideScene, outsideScene],
        analyzedRange: { startSeconds: 600, endSeconds: 1_500 },
        videoDurationSeconds: 3_600,
        settings: { fps: null, mediaResolution: null, model },
      }),
    )
    expect(fetchVideosMock).toHaveBeenCalledExactlyOnceWith(videosRequest, youtubeClient, signal)
    expect(analyze).toHaveBeenCalledTimes(1)
    const [request] = analyze.mock.calls[0] ?? []
    expect(request).toStrictEqual({
      videoId,
      range: { startSeconds: 600, endSeconds: 1_500 },
      question,
      model,
    })
  })

  it(caseTitle(cases.requestedSettings), async () => {
    const input: AnalyzeVideoInput = {
      video: videoId,
      question,
      fps: 2,
      mediaResolution: 'high',
    }

    const result = await handleAnalyzeVideo(input, dependencies, new AbortController().signal)

    expect(result).toMatchObject({
      ok: true,
      data: {
        analyzedRange: { startSeconds: 0, endSeconds: 164 },
        settings: { fps: 2, mediaResolution: 'high', model },
      },
    })
    expect(analyze.mock.calls[0]?.[0]).toStrictEqual({
      videoId,
      range: { startSeconds: 0, endSeconds: 164 },
      fps: 2,
      mediaResolution: 'high',
      question,
      model,
    })
  })

  it.each(caseRows(cases.notConfigured, { validVideo: videoId, invalidVideo: '' }))(
    '$name',
    async ({ data: video }) => {
      const result = await handleAnalyzeVideo(
        { video, question },
        { youtubeClient, videoAnalysis: null },
        new AbortController().signal,
      )

      expect(expectFailureResult(result)).toMatchObject({
        name: EN.GEMINI_NOT_CONFIGURED,
        code: 3401,
      })
      expect(fetchVideosMock).not.toHaveBeenCalled()
    },
  )

  it(caseTitle(cases.invalidVideo), async () => {
    const result = await handleAnalyzeVideo(
      { video: '', question },
      dependencies,
      new AbortController().signal,
    )

    expect(expectFailureResult(result).name).toBe(EN.INPUT_INVALID_VIDEO)
    expect(fetchVideosMock).not.toHaveBeenCalled()
    expect(analyze).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.notAnalyzed, {
      youtubeFailure: {
        fetched: failure(EN.YOUTUBE_QUOTA_EXCEEDED, { params: { httpStatus: 403 } }),
        startSeconds: 0,
        expected: { name: EN.YOUTUBE_QUOTA_EXCEEDED },
      },
      missingVideo: {
        fetched: success(new Map()),
        startSeconds: 0,
        expected: { name: EN.VIDEO_UNAVAILABLE, code: 3005 },
      },
      invalidVideoData: {
        fetched: fetchedVideo(failure(EN.YOUTUBE_RESPONSE_INVALID)),
        startSeconds: 0,
        expected: { name: EN.YOUTUBE_RESPONSE_INVALID },
      },
      unknownDuration: {
        fetched: fetchedVideo(success(videoMetadata(null))),
        startSeconds: 0,
        expected: { name: EN.VIDEO_DURATION_UNAVAILABLE, code: 3411 },
      },
      invalidRange: {
        fetched: fetchedVideo(success(videoMetadata(3_600))),
        startSeconds: 3_600,
        expected: {
          name: EN.INPUT_INVALID_ANALYSIS_RANGE,
          code: 2011,
          params: { durationSeconds: 3_600 },
        },
      },
    } satisfies Record<
      string,
      {
        readonly fetched: FetchResult
        readonly startSeconds: number
        readonly expected: Partial<AppError>
      }
    >),
  )('$name', async ({ data: { fetched, startSeconds, expected } }) => {
    fetchVideosMock.mockResolvedValue(fetched)

    const result = await handleAnalyzeVideo(
      { video: videoId, question, startSeconds },
      dependencies,
      new AbortController().signal,
    )

    expect(expectFailureResult(result)).toMatchObject(expected)
    expect(fetchVideosMock).toHaveBeenCalledTimes(1)
    expect(analyze).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.analysisFailure), async () => {
    const analysisFailure = failure(EN.GEMINI_RATE_LIMITED)
    analyze.mockResolvedValue(analysisFailure)

    const result = await handleAnalyzeVideo(
      { video: videoId, question },
      dependencies,
      new AbortController().signal,
    )

    expect(expectFailureResult(result)).toBe(analysisFailure.error)
    expect(analyze).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.timeout), async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] })
    const received = pendingAnalysis()
    const controller = new AbortController()

    const response = handleAnalyzeVideo(
      { video: videoId, question },
      dependencies,
      controller.signal,
    )
    await vi.advanceTimersByTimeAsync(50_000)

    expect(expectFailureResult(await response)).toMatchObject({
      name: EN.GEMINI_TIMEOUT,
      code: 3407,
      params: { timeoutMs: 50_000 },
    })
    expect(analyze).toHaveBeenCalledTimes(1)
    expect(received.signal?.aborted).toBe(true)
    expect(controller.signal.aborted).toBe(false)
  })

  it(caseTitle(cases.cancelled), async () => {
    const received = pendingAnalysis()
    const controller = new AbortController()
    const reason = new Error('Client cancelled.')

    const response = handleAnalyzeVideo(
      { video: videoId, question },
      dependencies,
      controller.signal,
    )
    await vi.waitFor(() => {
      expect(analyze).toHaveBeenCalledTimes(1)
    })
    controller.abort(reason)

    await expect(response).rejects.toBe(reason)
    expect(analyze).toHaveBeenCalledTimes(1)
    expect(received.signal?.aborted).toBe(true)
  })
})
