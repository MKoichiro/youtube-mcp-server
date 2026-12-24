import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, type Result, success } from '#src/result/index'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import {
  fetchVideoSubtitles,
  type VideoSubtitleResult,
} from '#src/tools/getVideoTranscript/fetchVideoSubtitles'
import { handleGetVideoTranscript } from '#src/tools/getVideoTranscript/handleGetVideoTranscript'
import type { GetVideoTranscriptInput } from '#src/tools/getVideoTranscript/schema/inputSchema'
import { encodeTranscriptCursor } from '#src/tools/getVideoTranscript/transcriptCursorCodec'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseTitle } from '#test/cases/helpers'
import { handleGetVideoTranscriptSuite } from '#test/cases/unit/tools/getVideoTranscript/handleGetVideoTranscript'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/logging/index', () => ({ logger: { warn: vi.fn() } }))
vi.mock('#src/tools/getVideoTranscript/fetchVideoSubtitles', () => ({
  fetchVideoSubtitles: vi.fn(),
}))

const cases = handleGetVideoTranscriptSuite.cases
const video = YTF.VIDEO_ID.DEFAULT
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const fetched = vi.mocked(fetchVideoSubtitles)
const closed = { list: { status: 'closed' }, download: { status: 'closed' } } as const
/**
 * Builds a retrieved automatic subtitle result.
 *
 * @param webVtt - Complete WebVTT fixture body.
 * @returns A successful acquisition result for the fixture video.
 */
const retrieved = (webVtt: string) =>
  success<VideoSubtitleResult>({
    status: 'retrieved',
    videoId: video,
    language: null,
    subtitleType: 'automatic',
    webVtt,
  })

/**
 * Creates a promise that the test can resolve later.
 *
 * @returns The pending promise and its resolving function.
 */
const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

/**
 * Creates isolated storage and cleanup spies for the handler.
 *
 * @returns The request function, save spy, and cleanup tracker.
 */
const setup = () => {
  const store = createTranscriptStore()
  const save = vi.spyOn(store, 'save')
  const trackCleanup = vi.fn<(cleanup: Promise<unknown>) => void>()
  /**
   * Executes the handler against this test's storage and spies.
   *
   * @param input - Initial or continuation request.
   * @param signal - Cancellation signal, defaulting to an active signal.
   * @returns A promise resolving to the transcript page or a classified failure.
   * @throws Rejects when the request is cancelled or an unexpected exception occurs.
   */
  const run = (input: GetVideoTranscriptInput, signal = new AbortController().signal) =>
    handleGetVideoTranscript(input, { youtubeClient, store, trackCleanup }, signal)
  return { run, save, trackCleanup }
}

/**
 * Arranges independently pending acquisition and cleanup.
 *
 * @returns Controls for settling the mocked result and cleanup promises.
 */
const pendingAcquisition = () => {
  const result = deferred<Result<VideoSubtitleResult>>()
  const cleanup = deferred<typeof closed>()
  fetched.mockReturnValue({ result: result.promise, cleanup: cleanup.promise })
  return { result, cleanup }
}

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('handleGetVideoTranscript', () => {
  it(caseTitle(cases.happyPages), async () => {
    const { run, save, trackCleanup } = setup()
    const { result, cleanup } = pendingAcquisition()
    const longText = 'a'.repeat(50_010)
    const firstPage = run({ video: `https://youtu.be/${video}?t=3` })
    expect(fetched).toHaveBeenCalledExactlyOnceWith(
      video,
      {},
      youtubeClient,
      expect.any(AbortSignal),
      expect.any(Function),
    )
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup.promise)
    result.resolve(
      retrieved(
        [
          'WEBVTT',
          '',
          '00:00:00.000 --> 00:00:01.000',
          longText,
          '',
          'bad --> bad',
          'first error',
          '',
          '00:00:09.000 --> 00:00:02.000',
          'second error',
        ].join('\n'),
      ),
    )

    // Return page one while cleanup is pending and log segment issues even if they first appear on later pages.
    const first = await firstPage
    assert(first.ok)
    expect(first.data).toMatchObject({ videoId: video, language: null, subtitleType: 'automatic' })
    expect(first.data.segments).toHaveLength(1)
    const prefix = first.data.segments[0]
    assert(prefix?.partial === true && prefix.error === undefined)
    const cursor = first.data.nextCursor
    assert(cursor !== null)
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('transcript.conversion.segment_errors', {
      params: { affectedSegmentCount: 2 },
    })
    cleanup.resolve(closed)

    const next = await run({ cursor })
    assert(next.ok)
    expect(next.data.nextCursor).toBeNull()
    const [suffix, firstError, secondError] = next.data.segments
    assert(suffix?.partial === true)
    expect(prefix.text + suffix.text).toBe(longText)
    expect(next.data.segments).toHaveLength(3)
    expect(firstError).toMatchObject({
      startSeconds: null,
      endSeconds: null,
      text: 'first error',
      error: { message: expect.any(String) as unknown },
    })
    expect(secondError).toMatchObject({
      startSeconds: 9,
      endSeconds: 2,
      text: 'second error',
      error: { message: expect.any(String) as unknown },
    })
    expect(await run({ cursor })).toStrictEqual(next)
    expect(fetched).toHaveBeenCalledTimes(1)
    expect(trackCleanup).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledTimes(1)
  })

  it(caseTitle(cases.emptyTranscript), async () => {
    fetched.mockReturnValue({
      result: Promise.resolve(retrieved('WEBVTT\n\n')),
      cleanup: Promise.resolve(closed),
    })
    const { run, save } = setup()
    expect(await run({ video })).toStrictEqual(
      success({
        videoId: video,
        language: null,
        subtitleType: 'automatic',
        segments: [],
        nextCursor: null,
      }),
    )
    expect(save).toHaveBeenCalledTimes(1)
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidVideo), async () => {
    const { run, save, trackCleanup } = setup()
    expect(expectFailureResult(await run({ video: '' })).name).toBe(EN.INPUT_INVALID_VIDEO)
    expect(fetched).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
    expect(trackCleanup).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidCursor), async () => {
    const { run, trackCleanup } = setup()
    expect(expectFailureResult(await run({ cursor: '' })).name).toBe(
      EN.INPUT_INVALID_TRANSCRIPT_CURSOR,
    )
    expect(fetched).not.toHaveBeenCalled()
    expect(trackCleanup).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.unavailableCursor), async () => {
    const { run, trackCleanup } = setup()
    const cursor = encodeTranscriptCursor({
      version: 1,
      transcriptId: '12345678-1234-4234-8234-123456789abc',
      position: { segmentIndex: 0, textOffset: 0 },
    })
    expect(expectFailureResult(await run({ cursor })).name).toBe(EN.TRANSCRIPT_RESULT_UNAVAILABLE)
    expect(fetched).not.toHaveBeenCalled()
    expect(trackCleanup).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.acquisitionFailure), async () => {
    const failed = failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10_000 } })
    const cleanup = Promise.resolve(closed)
    fetched.mockReturnValue({ result: Promise.resolve(failed), cleanup })
    const { run, save, trackCleanup } = setup()
    expect(await run({ video })).toBe(failed)
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup)
    expect(save).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.conversionFailure), async () => {
    fetched.mockReturnValue({
      result: Promise.resolve(retrieved('WEBVTT\n\nunrecognized block')),
      cleanup: Promise.resolve(closed),
    })
    const { run, save } = setup()
    expect(expectFailureResult(await run({ video })).name).toBe(EN.TRANSCRIPT_WEBVTT_INVALID)
    expect(save).not.toHaveBeenCalled()
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.unexpectedFailure), async () => {
    const error = new Error('Unexpected failure while acquiring subtitles.')
    const cleanup = Promise.resolve(closed)
    fetched.mockReturnValue({ result: Promise.reject(error), cleanup })
    const { run, save, trackCleanup } = setup()
    await expect(run({ video })).rejects.toBe(error)
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup)
    expect(save).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.deadline), async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] })
    const { run, save, trackCleanup } = setup()
    const { result, cleanup } = pendingAcquisition()
    const controller = new AbortController()
    const response = run({ video }, controller.signal)
    vi.advanceTimersByTime(50_000)

    expect(expectFailureResult(await response)).toMatchObject({
      name: EN.TRANSCRIPT_TIMEOUT,
      code: 3118,
      params: { timeoutMs: 50_000 },
    })
    expect(controller.signal.aborted).toBe(false)
    expect(fetched.mock.calls[0]?.[3].aborted).toBe(true)
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup.promise)
    result.resolve(retrieved('WEBVTT\n\n'))
    await result.promise
    expect(save).not.toHaveBeenCalled()
    cleanup.resolve(closed)
  })

  it(caseTitle(cases.cancelled), async () => {
    const { run, save, trackCleanup } = setup()
    const { result, cleanup } = pendingAcquisition()
    const controller = new AbortController()
    const reason = new Error('Client cancelled.')
    const response = run({ video }, controller.signal)
    controller.abort(reason)

    await expect(response).rejects.toBe(reason)
    expect(fetched.mock.calls[0]?.[3].reason).toBe(reason)
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup.promise)
    result.resolve(retrieved('WEBVTT\n\n'))
    await result.promise
    expect(save).not.toHaveBeenCalled()
    cleanup.resolve(closed)
  })
})
