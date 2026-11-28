import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { abortLogging, shutdownLogging } from '#src/logging/index'
import { createProcessShutdown } from '#src/runtime/processShutdown'
import { caseTitle } from '#test/cases/helpers'
import { processShutdownSuite } from '#test/cases/unit/runtime/processShutdown'

vi.mock('#src/logging/index', () => ({
  logger: { info: vi.fn() },
  abortLogging: vi.fn(),
  shutdownLogging: vi.fn().mockResolvedValue(undefined),
}))

const cases = processShutdownSuite.cases
const originalExitCode = process.exitCode

/**
 * Controls fulfillment or rejection of pending cleanup in shutdown tests.
 * Let the test control when cleanup completes or fails.
 *
 * @returns The promise and functions that settle it.
 */
const createGate = () => {
  let resolve!: () => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<void>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  process.exitCode = undefined
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  process.exitCode = originalExitCode
})

describe('process shutdown', () => {
  it(caseTitle(cases.synchronousStop), async () => {
    const gate = createGate()
    const onStopping = vi.fn()
    const reportError = vi.fn()
    let stoppingDuringCleanup = false
    let reentrantCompletion: Promise<void> | undefined
    const beginCleanup = vi.fn(() => {
      stoppingDuringCleanup = shutdown.stopping
      reentrantCompletion = shutdown.stop('SIGINT')
      return [gate.promise]
    })
    const shutdown = createProcessShutdown({
      beginCleanup,
      reportError,
      onStopping,
    })

    expect(shutdown.stopping).toBe(false)
    const completion = shutdown.stop('CONNECTION_CLOSED')
    expect(shutdown.stop('SIGTERM')).toBe(completion)
    expect(reentrantCompletion).toBe(completion)

    expect(shutdown.stopping).toBe(true)
    expect(stoppingDuringCleanup).toBe(true)
    expect(beginCleanup).toHaveBeenCalledOnce()
    expect(onStopping).toHaveBeenCalledExactlyOnceWith('CONNECTION_CLOSED', 0)
    expect(process.exitCode).toBe(0)
    expect(vi.getTimerCount()).toBe(1)
    expect(shutdownLogging).not.toHaveBeenCalled()
    gate.resolve()
    await completion
    expect(shutdownLogging).toHaveBeenCalledOnce()
    expect(reportError).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.waitsForLogging), async () => {
    const logGate = createGate()
    vi.mocked(shutdownLogging).mockImplementationOnce(() => logGate.promise)
    const shutdown = createProcessShutdown({
      beginCleanup: () => [],
      reportError: vi.fn(),
      onStopping: vi.fn(),
    })
    let completed = false
    const completion = shutdown.stop('SIGTERM')
    void completion.then(() => {
      completed = true
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(shutdownLogging).toHaveBeenCalledOnce()
    expect(completed).toBe(false)

    logGate.resolve()
    await completion
    expect(completed).toBe(true)
  })

  // Check the real timer's reference state to ensure the timer alone cannot keep the process alive.
  it(caseTitle(cases.unrefDeadline), async () => {
    vi.useRealTimers()
    const timeoutSpy = vi.spyOn(globalThis, 'setTimeout')
    // Keep the test process alive if the deadline unexpectedly fires.
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    const shutdown = createProcessShutdown({
      beginCleanup: () => [],
      reportError: vi.fn(),
      onStopping: vi.fn(),
    })

    try {
      const completion = shutdown.stop('CONNECTION_CLOSED')
      expect(timeoutSpy).toHaveBeenCalledOnce()
      const scheduled = timeoutSpy.mock.results[0]
      if (scheduled === undefined || scheduled.type !== 'return') {
        throw new Error('Expected the shutdown deadline timer')
      }
      expect(scheduled.value.hasRef()).toBe(false)

      // Wait for asynchronous logger shutdown before starting the next test.
      await completion
      expect(shutdownLogging).toHaveBeenCalledOnce()
    } finally {
      const scheduled = timeoutSpy.mock.results[0]
      if (scheduled?.type === 'return') {
        clearTimeout(scheduled.value)
      }
      vi.restoreAllMocks()
      // Restore the fake clock for cleanup in the shared afterEach.
      vi.useFakeTimers()
    }
  })

  it(caseTitle(cases.existingExitCode), async () => {
    process.exitCode = 23
    const onStopping = vi.fn()
    const shutdown = createProcessShutdown({
      beginCleanup: () => [],
      reportError: vi.fn(),
      onStopping,
    })

    const completion = shutdown.stop('SIGTERM')
    expect(process.exitCode).toBe(23)
    expect(onStopping).toHaveBeenCalledExactlyOnceWith('SIGTERM', 23)
    await completion
    expect(shutdownLogging).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.pendingAndFailure), async () => {
    const failed = createGate()
    const pending = createGate()
    const failure = new Error('cleanup failed')
    const reportError = vi.fn()
    const shutdown = createProcessShutdown({
      beginCleanup: () => [failed.promise, pending.promise],
      reportError,
      onStopping: vi.fn(),
    })

    const completion = shutdown.stop('SIGTERM')
    failed.reject(failure)
    await vi.advanceTimersByTimeAsync(0)
    expect(reportError).not.toHaveBeenCalled()
    expect(shutdownLogging).not.toHaveBeenCalled()

    pending.resolve()
    await completion
    expect(reportError).toHaveBeenCalledExactlyOnceWith(failure)
    expect(shutdownLogging).toHaveBeenCalledOnce()
    expect(reportError.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(shutdownLogging).mock.invocationCallOrder[0] ?? 0,
    )
  })

  it(caseTitle(cases.deadline), () => {
    const pending = createGate()
    const onDeadline = vi.fn()
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    const shutdown = createProcessShutdown({
      beginCleanup: () => [pending.promise],
      reportError: vi.fn(),
      onStopping: vi.fn(),
      onDeadline,
    })

    void shutdown.stop('SIGTERM')
    vi.advanceTimersByTime(999)
    expect(onDeadline).not.toHaveBeenCalled()
    expect(abortLogging).not.toHaveBeenCalled()
    expect(exit).not.toHaveBeenCalled()
    expect(shutdownLogging).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(onDeadline).toHaveBeenCalledOnce()
    expect(abortLogging).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledExactlyOnceWith(143)
    expect(onDeadline.mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(abortLogging).mock.invocationCallOrder[0] ?? 0,
    )
    expect(vi.mocked(abortLogging).mock.invocationCallOrder[0]).toBeLessThan(
      exit.mock.invocationCallOrder[0] ?? 0,
    )
  })

  it(caseTitle(cases.deadlineFailure), () => {
    const pending = createGate()
    const failure = new Error('force close failed')
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)
    const shutdown = createProcessShutdown({
      beginCleanup: () => [pending.promise],
      reportError: vi.fn(),
      onStopping: vi.fn(),
      onDeadline: () => {
        throw failure
      },
    })

    void shutdown.stop('SIGINT')
    expect(() => vi.advanceTimersByTime(1_000)).toThrow(failure)
    expect(abortLogging).toHaveBeenCalledOnce()
    expect(exit).toHaveBeenCalledExactlyOnceWith(130)
  })
})
