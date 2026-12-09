import { addAbortListener } from 'node:events'

import type { Failure } from '#lib/result/index'
import type { AppError } from '#src/errors/index'
import type { Result } from '#src/result/index'

/** Time limit applied by runWithDeadline and the failure it reports when the limit expires. */
export type DeadlineOptions = {
  /**
   * Time limit in milliseconds, measured from the start of the call. It must be an integer from 1
   * to 2,147,483,647, the range that Node timers support.
   */
  readonly timeoutMs: number
  /**
   * Creates the failure returned when the time limit expires.
   *
   * @param timeoutMs - The configured time limit, for use in the error parameters.
   * @returns A failure that describes the expired time limit.
   */
  readonly createTimeoutFailure: (timeoutMs: number) => Failure<AppError>
}

/**
 * Applies a single time limit to a tool operation and waits for its outcome.
 *
 * @remarks
 * The operation receives an abort signal and a synchronous deadline check. Both observe MCP
 * cancellation and the time limit, measured on the monotonic clock rather than the system time.
 * The caller stops waiting on cancellation or expiry even if the operation is still pending.
 *
 * MCP cancellation takes precedence over expiry, so a request cancelled after its time limit
 * still rejects with the client's reason. A timer notification that arrives before the limit on
 * the monotonic clock is rescheduled for the remaining time instead of expiring early.
 *
 * @param requestSignal - Cancellation signal supplied by the MCP client.
 * @param options - Time limit and the failure to return when it expires.
 * @param run - Operation that receives the combined signal and the deadline check.
 * @returns A promise resolving to the operation's result, or to the failure from
 * options.createTimeoutFailure when the time limit expires first.
 * @throws Rejects with a RangeError for an invalid time limit, the client's cancellation reason, or
 * an unexpected exception from the operation.
 */
export const runWithDeadline = async <T>(
  requestSignal: AbortSignal,
  { timeoutMs, createTimeoutFailure }: DeadlineOptions,
  run: (signal: AbortSignal, checkDeadline: () => void) => Result<T> | Promise<Result<T>>,
): Promise<Result<T>> => {
  // Zero or less would expire before the operation starts. Node timers fire NaN or a delay above
  // 2,147,483,647 ms after 1 ms, so the deadline would reschedule itself every millisecond.
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
    throw new RangeError('Expected a positive integer supported by Node timers for the time limit.')
  }
  requestSignal.throwIfAborted()

  const expiresAt = performance.now() + timeoutMs
  const deadline = new AbortController()
  const signal = AbortSignal.any([requestSignal, deadline.signal])
  /**
   * Aborts the internal signal with a timeout reason.
   *
   * @returns No value.
   */
  const expire = (): void => deadline.abort(new DOMException('Deadline exceeded.', 'TimeoutError'))

  /**
   * Checks cancellation and the monotonic deadline during synchronous work.
   *
   * @returns No value.
   * @throws The client's abort reason or the internal timeout exception.
   */
  const checkDeadline = (): void => {
    requestSignal.throwIfAborted()
    if (!deadline.signal.aborted && performance.now() >= expiresAt) {
      expire()
    }
    deadline.signal.throwIfAborted()
  }

  /**
   * Expires the deadline or reschedules an early timer notification.
   *
   * @returns No value.
   */
  const onTimer = (): void => {
    const remainingMs = expiresAt - performance.now()
    if (remainingMs <= 0) {
      expire()
      return
    }
    // An early timer notification must wait for the remaining time.
    timer = setTimeout(onTimer, Math.ceil(remainingMs)).unref()
  }
  let timer = setTimeout(onTimer, timeoutMs).unref()
  let listener: Disposable | undefined
  const interrupted = new Promise<void>((resolve) => {
    listener = addAbortListener(signal, () => resolve())
  })
  try {
    checkDeadline()
    const result = run(signal, checkDeadline)
    await Promise.race([result, interrupted])
    // If the wait ended on cancellation, stop here. Otherwise the result has settled.
    checkDeadline()
    return result
  } catch (cause) {
    requestSignal.throwIfAborted()
    if (deadline.signal.aborted && cause === deadline.signal.reason) {
      return createTimeoutFailure(timeoutMs)
    }
    throw cause
  } finally {
    listener?.[Symbol.dispose]()
    clearTimeout(timer)
  }
}
