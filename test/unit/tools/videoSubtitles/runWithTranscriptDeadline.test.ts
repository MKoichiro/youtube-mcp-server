import { getEventListeners } from 'node:events'

import { afterEach, assert, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import {
  type NoMatchingSubtitles,
  noMatchingSubtitlesSchema,
} from '#src/tools/getVideoTranscript/schema/noMatchingSubtitlesSchema'
import { runWithTranscriptDeadline } from '#src/tools/videoSubtitles/runWithTranscriptDeadline'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runWithTranscriptDeadlineSuite } from '#test/cases/unit/tools/videoSubtitles/runWithTranscriptDeadline'
import { YTF } from '#test/fixtures/youtube'

const cases = runWithTranscriptDeadlineSuite.cases
const timeoutMs = 50_000
const reason = { message: 'client cancelled' }
/**
 * Simulates work that remains pending across a deadline.
 *
 * @returns A promise that never settles.
 */
const pending = () => new Promise<never>(() => {})
const unexpected = new DOMException('Foreign timeout.', 'TimeoutError')
const page = success('page')

const noMatch = new AppError(EN.TRANSCRIPT_NO_MATCHING_SUBTITLES)
const alternatives = failure(
  noMatch,
  noMatchingSubtitlesSchema.parse({
    videoId: YTF.VIDEO_ID.DEFAULT,
    error: { code: noMatch.code, message: noMatch.message },
    subtitles: [
      { language: 'ja', subtitleType: 'manual', status: 'candidate', unavailableReason: null },
    ],
  }),
)

let now: number
beforeEach(() => {
  // Advance elapsed synchronous time without firing timers.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  now = 120
  vi.spyOn(performance, 'now').mockImplementation(() => now)
})

afterEach(() => {
  try {
    expect(vi.getTimerCount()).toBe(0)
  } finally {
    vi.restoreAllMocks()
    vi.useRealTimers()
  }
})

/**
 * Advances both the monotonic test clock and its timers.
 *
 * @param elapsed - Elapsed time in milliseconds.
 * @returns No value.
 */
const advanceTimers = (elapsed: number) => {
  now += elapsed
  vi.advanceTimersByTime(elapsed)
}

/**
 * Checks the classified transcript deadline failure.
 *
 * @param result - Result from the deadline wrapper.
 * @returns No value.
 * @throws Fails if the error name, code, or timeout differs.
 */
const expectTimeout = (result: Result<unknown>) => {
  expect(result).toMatchObject({
    ok: false,
    error: { name: EN.TRANSCRIPT_TIMEOUT, code: 3118, params: { timeoutMs } },
  })
}

describe('runWithTranscriptDeadline', () => {
  it(caseTitle(cases.beforeDeadline), async () => {
    const run = vi.fn((signal: AbortSignal, checkDeadline: () => void) => {
      now += timeoutMs - 1
      checkDeadline()
      expect(signal.aborted).toBe(false)
      return page
    })

    const result = await runWithTranscriptDeadline(new AbortController().signal, run)
    expectTypeOf(result).toEqualTypeOf<Result<string>>()
    expect(result).toBe(page)
    const signal = run.mock.calls[0]?.[0]
    assert.isDefined(signal)
    expect(getEventListeners(signal, 'abort')).toHaveLength(0)
  })

  it(caseTitle(cases.apiTimeout), async () => {
    const error = failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10_000 } })
    await expect(
      runWithTranscriptDeadline(new AbortController().signal, () => Promise.resolve(error)),
    ).resolves.toBe(error)
  })

  it(caseTitle(cases.alternatives), async () => {
    const result = await runWithTranscriptDeadline(
      new AbortController().signal,
      (): Promise<Result<string, NoMatchingSubtitles>> => Promise.resolve(alternatives),
    )
    expectTypeOf(result).toEqualTypeOf<Result<string, NoMatchingSubtitles>>()
    expect(result).toBe(alternatives)
    assert(!result.ok)
    expect(result.data).toBe(alternatives.data)
    expect(result.error.code).toBe(3119)
  })

  it(caseTitle(cases.expiredAlternatives), async () => {
    const result = await runWithTranscriptDeadline<string, NoMatchingSubtitles>(
      new AbortController().signal,
      () => {
        now += timeoutMs
        return alternatives
      },
    )
    expect(result).toMatchObject({ ok: false, error: { code: 3118 } })
    expect(result).not.toHaveProperty('data')
  })

  it(caseTitle(cases.incomplete), async () => {
    const incomplete = failure(EN.TRANSCRIPT_LIST_INCOMPLETE)
    const result = await runWithTranscriptDeadline<string, NoMatchingSubtitles>(
      new AbortController().signal,
      () => incomplete,
    )
    expect(result).toBe(incomplete)
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.exception, {
      /**
       * Simulates an exception unrelated to the request deadline.
       *
       * @returns Never returns normally.
       * @throws Throws the test's unrelated timeout exception.
       */
      synchronous: () => {
        throw unexpected
      },
      /**
       * Simulates an asynchronous exception unrelated to the deadline.
       *
       * @returns A promise rejecting with the unrelated timeout exception.
       * @throws Rejects with the test's unrelated exception.
       */
      asynchronous: () => Promise.reject(unexpected),
    }),
  )('$name', async ({ data }) => {
    await expect(runWithTranscriptDeadline(new AbortController().signal, data)).rejects.toBe(
      unexpected,
    )
  })

  it(caseTitle(cases.abortedBeforeStart), async () => {
    const run = vi.fn(() => page)
    await expect(runWithTranscriptDeadline(AbortSignal.abort(reason), run)).rejects.toBe(reason)
    expect(run).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.interruptWait), async () => {
    const controller = new AbortController()
    const run = vi.fn<(signal: AbortSignal) => Promise<never>>(pending)
    const response = runWithTranscriptDeadline(controller.signal, run)
    controller.abort(reason)

    await expect(response).rejects.toBe(reason)
    const signal = run.mock.calls[0]?.[0]
    assert.isDefined(signal)
    expect(signal.reason).toBe(reason)
  })

  it(caseTitle(cases.timerExpiry), async () => {
    const run = vi.fn<(signal: AbortSignal) => Promise<never>>(pending)
    const response = runWithTranscriptDeadline(new AbortController().signal, run)
    const signal = run.mock.calls[0]?.[0]
    assert.isDefined(signal)

    advanceTimers(timeoutMs - 1)
    expect(signal.aborted).toBe(false)
    advanceTimers(1)
    expect(signal.aborted).toBe(true)
    expectTimeout(await response)
  })

  it(caseTitle(cases.earlyNotification), async () => {
    const run = vi.fn<(signal: AbortSignal) => Promise<never>>(pending)
    const response = runWithTranscriptDeadline(new AbortController().signal, run)
    const signal = run.mock.calls[0]?.[0]
    assert.isDefined(signal)

    // The timer has fired while the monotonic clock still shows 0.5 ms until the original deadline.
    now += timeoutMs - 0.5
    vi.advanceTimersByTime(timeoutMs)
    expect(signal.aborted).toBe(false)
    expect(vi.getTimerCount()).toBe(1)

    now += 0.5
    vi.advanceTimersByTime(1)
    expect(signal.aborted).toBe(true)
    expectTimeout(await response)
  })

  it(caseTitle(cases.cancelAfterEarlyNotification), async () => {
    const controller = new AbortController()
    const response = runWithTranscriptDeadline(controller.signal, pending)
    now += timeoutMs - 0.5
    vi.advanceTimersByTime(timeoutMs)
    expect(vi.getTimerCount()).toBe(1)

    controller.abort(reason)
    await expect(response).rejects.toBe(reason)
    expect(vi.getTimerCount()).toBe(0)
  })

  it(caseTitle(cases.checkpointExpiry), async () => {
    const afterCheck = vi.fn()
    const response = await runWithTranscriptDeadline(
      new AbortController().signal,
      (_signal, checkDeadline) => {
        now += 20_000
        checkDeadline()
        now += 30_000
        checkDeadline()
        afterCheck()
        return page
      },
    )

    expectTimeout(response)
    expect(afterCheck).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.overdueResult), async () => {
    const response = await runWithTranscriptDeadline(new AbortController().signal, () => {
      now += timeoutMs
      return page
    })
    expectTimeout(response)
  })

  it(caseTitle(cases.cancellationWins), async () => {
    const controller = new AbortController()
    const response = runWithTranscriptDeadline(controller.signal, pending)
    // The deadline has fired and the response settles on the next microtask.
    advanceTimers(timeoutMs)
    controller.abort(reason)
    await expect(response).rejects.toBe(reason)
  })

  it(caseTitle(cases.independentRequests), async () => {
    const first = runWithTranscriptDeadline(new AbortController().signal, pending)
    advanceTimers(20_000)
    const finishSecond = new AbortController()
    const second = runWithTranscriptDeadline(finishSecond.signal, pending)
    advanceTimers(30_000)
    expectTimeout(await first)
    expect(vi.getTimerCount()).toBe(1)
    finishSecond.abort(reason)
    await expect(second).rejects.toBe(reason)
  })
})
