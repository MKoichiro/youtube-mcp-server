import { getEventListeners } from 'node:events'

import {
  afterEach,
  assert,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  type Mock,
  vi,
} from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { type DeadlineOptions, runWithDeadline } from '#src/tools/runWithDeadline'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runWithDeadlineSuite } from '#test/cases/unit/tools/runWithDeadline'

const cases = runWithDeadlineSuite.cases
// Use a limit unlike the transcript deadline to show that the caller's value is applied.
const timeoutMs = 4_500
const reason = { message: 'client cancelled' }
/**
 * Simulates work that remains pending across a deadline.
 *
 * @returns A promise that never settles.
 */
const pending = () => new Promise<never>(() => {})
const unexpected = new DOMException('Foreign timeout.', 'TimeoutError')
const page = success('page')

let now: number
let createTimeoutFailure: Mock<DeadlineOptions['createTimeoutFailure']>
let options: DeadlineOptions
beforeEach(() => {
  // Advance elapsed synchronous time without firing timers.
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  now = 120
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  createTimeoutFailure = vi.fn((limitMs: number) =>
    failure(EN.GEMINI_TIMEOUT, { params: { timeoutMs: limitMs } }),
  )
  options = { timeoutMs, createTimeoutFailure }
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
 * Checks that the response is the failure created by the caller's factory for this limit.
 *
 * @param result - Result from the deadline wrapper.
 * @returns No value.
 * @throws Fails if the factory was not called once with the limit or its failure was not returned.
 */
const expectTimeout = (result: Result<unknown>) => {
  expect(createTimeoutFailure).toHaveBeenCalledOnce()
  expect(createTimeoutFailure).toHaveBeenCalledWith(timeoutMs)
  expect(result).toBe(createTimeoutFailure.mock.results[0]?.value)
  expect(result).toMatchObject({
    ok: false,
    error: { name: EN.GEMINI_TIMEOUT, code: 3407, params: { timeoutMs } },
  })
}

describe('runWithDeadline', () => {
  it(caseTitle(cases.beforeDeadline), async () => {
    const run = vi.fn((signal: AbortSignal, checkDeadline: () => void) => {
      now += timeoutMs - 1
      checkDeadline()
      expect(signal.aborted).toBe(false)
      return page
    })

    await expect(runWithDeadline(new AbortController().signal, options, run)).resolves.toBe(page)
    const signal = run.mock.calls[0]?.[0]
    assert.isDefined(signal)
    expect(getEventListeners(signal, 'abort')).toHaveLength(0)
    expect(createTimeoutFailure).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.operationFailure), async () => {
    const error = failure(EN.YOUTUBE_TIMEOUT, { params: { timeoutMs: 10_000 } })
    await expect(
      runWithDeadline(new AbortController().signal, options, () => Promise.resolve(error)),
    ).resolves.toBe(error)
    expect(createTimeoutFailure).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.failureData), async () => {
    const { signal } = new AbortController()
    const original = failure(new AppError(EN.YOUTUBE_NETWORK_ERROR), { count: 2 })
    const result = await runWithDeadline(
      signal,
      options,
      (): Result<string, { count: number }> => original,
    )
    expectTypeOf(result).toEqualTypeOf<Result<string, { count: number }>>()
    expect(result).toBe(original)
    const plain = await runWithDeadline(signal, options, () => page)
    expectTypeOf(plain).toEqualTypeOf<Result<string>>()
    expect(plain).toBe(page)
    expect(createTimeoutFailure).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.exception, {
      /**
       * Simulates an exception unrelated to the deadline.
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
    await expect(runWithDeadline(new AbortController().signal, options, data)).rejects.toBe(
      unexpected,
    )
  })

  it(caseTitle(cases.abortedBeforeStart), async () => {
    const run = vi.fn(() => page)
    await expect(runWithDeadline(AbortSignal.abort(reason), options, run)).rejects.toBe(reason)
    expect(run).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.interruptWait), async () => {
    const controller = new AbortController()
    const run = vi.fn<(signal: AbortSignal) => Promise<never>>(pending)
    const response = runWithDeadline(controller.signal, options, run)
    controller.abort(reason)

    await expect(response).rejects.toBe(reason)
    const signal = run.mock.calls[0]?.[0]
    assert.isDefined(signal)
    expect(signal.reason).toBe(reason)
  })

  it(caseTitle(cases.timerExpiry), async () => {
    const run = vi.fn<(signal: AbortSignal) => Promise<never>>(pending)
    const response = runWithDeadline(new AbortController().signal, options, run)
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
    const response = runWithDeadline(new AbortController().signal, options, run)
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
    const response = runWithDeadline(controller.signal, options, pending)
    now += timeoutMs - 0.5
    vi.advanceTimersByTime(timeoutMs)
    expect(vi.getTimerCount()).toBe(1)

    controller.abort(reason)
    await expect(response).rejects.toBe(reason)
    expect(vi.getTimerCount()).toBe(0)
  })

  it(caseTitle(cases.checkpointExpiry), async () => {
    const afterCheck = vi.fn()
    const response = await runWithDeadline(
      new AbortController().signal,
      options,
      (_signal, checkDeadline) => {
        now += 2_000
        checkDeadline()
        now += 2_500
        checkDeadline()
        afterCheck()
        return page
      },
    )

    expectTimeout(response)
    expect(afterCheck).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.overdueResult), async () => {
    const response = await runWithDeadline(new AbortController().signal, options, () => {
      now += timeoutMs
      return page
    })
    expectTimeout(response)
  })

  it(caseTitle(cases.cancellationWins), async () => {
    const controller = new AbortController()
    const response = runWithDeadline(controller.signal, options, pending)
    // The deadline has fired and the response settles on the next microtask.
    advanceTimers(timeoutMs)
    controller.abort(reason)
    await expect(response).rejects.toBe(reason)
    expect(createTimeoutFailure).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.independentLimits), async () => {
    const longerFailure = vi.fn((limitMs: number) =>
      failure(EN.TRANSCRIPT_TIMEOUT, { params: { timeoutMs: limitMs } }),
    )
    const first = runWithDeadline(new AbortController().signal, options, pending)
    const finishSecond = new AbortController()
    const second = runWithDeadline(
      finishSecond.signal,
      { timeoutMs: timeoutMs * 2, createTimeoutFailure: longerFailure },
      pending,
    )

    advanceTimers(timeoutMs)
    expectTimeout(await first)
    expect(longerFailure).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(1)
    finishSecond.abort(reason)
    await expect(second).rejects.toBe(reason)
  })

  it(caseTitle(cases.maximumLimit), async () => {
    await expect(
      runWithDeadline(
        new AbortController().signal,
        { timeoutMs: 2_147_483_647, createTimeoutFailure },
        () => page,
      ),
    ).resolves.toBe(page)
    expect(createTimeoutFailure).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidLimit, {
      zero: 0,
      fraction: 4_500.5,
      notANumber: Number.NaN,
      aboveTimerMaximum: 2_147_483_648,
    }),
  )('$name', async ({ data: limitMs }) => {
    const run = vi.fn(() => page)
    await expect(
      runWithDeadline(
        new AbortController().signal,
        { timeoutMs: limitMs, createTimeoutFailure },
        run,
      ),
    ).rejects.toBeInstanceOf(RangeError)
    expect(run).not.toHaveBeenCalled()
  })
})
