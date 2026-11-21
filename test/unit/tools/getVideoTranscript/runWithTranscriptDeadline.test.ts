import { getEventListeners } from 'node:events'

import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { runWithTranscriptDeadline } from '#src/tools/getVideoTranscript/runWithTranscriptDeadline'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runWithTranscriptDeadlineSuite } from '#test/cases/unit/tools/getVideoTranscript/runWithTranscriptDeadline'

const cases = runWithTranscriptDeadlineSuite.cases
const timeoutMs = 50_000
const reason = { message: 'client cancelled' }
const pending = () => new Promise<never>(() => {})
const unexpected = new DOMException('Foreign timeout.', 'TimeoutError')
const page = success('page')

let now: number
beforeEach(() => {
  // タイマーを発火させずに，同期処理中の経過時間だけを進められるようにする．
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

const advanceTimers = (elapsed: number) => {
  now += elapsed
  vi.advanceTimersByTime(elapsed)
}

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

    await expect(runWithTranscriptDeadline(new AbortController().signal, run)).resolves.toBe(page)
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

  it.each(
    caseRows(cases.exception, {
      synchronous: () => {
        throw unexpected
      },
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

    // タイマー通知は届いたが，単調時計では元の期限までまだ 0.5 ms 残っている．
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
    // 期限はすでに通知済みだが，応答は次のマイクロタスクで確定する．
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
