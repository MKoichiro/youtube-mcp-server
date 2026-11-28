import { addAbortListener } from 'node:events'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result } from '#src/result/index'

const TRANSCRIPT_TIMEOUT_MS = 50_000

/**
 * Applies a single deadline to a transcript request and waits for its outcome.
 *
 * @remarks
 * The operation receives an abort signal and a synchronous monotonic-clock deadline check. The
 * caller stops waiting on cancellation even if the operation is still pending.
 *
 * @param requestSignal - Cancellation signal supplied by the MCP client.
 * @param run - Operation that retrieves the initial page or builds a continuation.
 * @returns A promise resolving to the operation's result or a failure when the request deadline
 * expires.
 * @throws Rejects with the client's cancellation reason or an unexpected exception from the
 * operation.
 */
export const runWithTranscriptDeadline = async <T>(
  requestSignal: AbortSignal,
  run: (signal: AbortSignal, checkDeadline: () => void) => Result<T> | Promise<Result<T>>,
): Promise<Result<T>> => {
  requestSignal.throwIfAborted()

  const expiresAt = performance.now() + TRANSCRIPT_TIMEOUT_MS
  const deadline = new AbortController()
  const signal = AbortSignal.any([requestSignal, deadline.signal])
  /**
   * Aborts the internal signal with a timeout reason.
   *
   * @returns No value.
   */
  const expire = (): void =>
    deadline.abort(new DOMException('Transcript deadline exceeded.', 'TimeoutError'))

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
  let timer = setTimeout(onTimer, TRANSCRIPT_TIMEOUT_MS).unref()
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
      return failure(EN.TRANSCRIPT_TIMEOUT, { params: { timeoutMs: TRANSCRIPT_TIMEOUT_MS } })
    }
    throw cause
  } finally {
    listener?.[Symbol.dispose]()
    clearTimeout(timer)
  }
}
