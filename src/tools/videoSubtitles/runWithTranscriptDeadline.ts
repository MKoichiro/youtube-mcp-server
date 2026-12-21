import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result } from '#src/result/index'
import { type DeadlineOperation, runWithDeadline } from '#src/tools/runWithDeadline'

const TRANSCRIPT_TIMEOUT_MS = 50_000

/**
 * Applies a single deadline to a subtitle list or transcript request and waits for its outcome.
 *
 * @remarks
 * The operation receives an abort signal and a synchronous monotonic-clock deadline check. The
 * caller stops waiting on cancellation even if the operation is still pending.
 *
 * The deadline rules are shared with other tools through runWithDeadline. This function supplies
 * the 50-second transcript limit and error 3118.
 *
 * @typeParam T - Value returned on success.
 * @param requestSignal - Cancellation signal supplied by the MCP client.
 * @param run - Operation that lists subtitles, retrieves an initial page or builds a continuation.
 * @returns A promise resolving to the operation's result with its original data, or a
 * timeout failure without data when the request deadline expires.
 * @throws Rejects with the client's cancellation reason or an unexpected exception from the
 * operation.
 */
export function runWithTranscriptDeadline<T>(
  requestSignal: AbortSignal,
  run: DeadlineOperation<T>,
): Promise<Result<T>>
/**
 * Preserves failure data such as a subtitle list within the transcript deadline.
 *
 * @param requestSignal - Client cancellation signal.
 * @param run - Transcript operation whose failure may include data.
 * @returns A promise resolving to the original result or error 3118 without data.
 * @throws Rejects on cancellation or an unexpected exception.
 */
export function runWithTranscriptDeadline<T, FailureData>(
  requestSignal: AbortSignal,
  run: DeadlineOperation<T, FailureData>,
): Promise<Result<T, FailureData>>
/**
 * Applies the same transcript limit to both forms of operation.
 *
 * @param requestSignal - Client cancellation signal.
 * @param run - Operation sharing the transcript deadline.
 * @returns A promise resolving to the operation result or error 3118.
 * @throws Rejects on cancellation or an unexpected exception.
 */
export function runWithTranscriptDeadline<T, FailureData = never>(
  requestSignal: AbortSignal,
  run: DeadlineOperation<T, FailureData>,
): Promise<Result<T, FailureData>> {
  return runWithDeadline(
    requestSignal,
    {
      timeoutMs: TRANSCRIPT_TIMEOUT_MS,
      createTimeoutFailure: (timeoutMs) =>
        failure(EN.TRANSCRIPT_TIMEOUT, { params: { timeoutMs } }),
    },
    run,
  )
}
