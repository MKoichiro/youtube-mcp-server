import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result } from '#src/result/index'
import { runWithDeadline } from '#src/tools/runWithDeadline'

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
 * @param requestSignal - Cancellation signal supplied by the MCP client.
 * @param run - Operation that lists subtitles, retrieves an initial page or builds a continuation.
 * @returns A promise resolving to the operation's result or a failure when the request deadline
 * expires.
 * @throws Rejects with the client's cancellation reason or an unexpected exception from the
 * operation.
 */
export const runWithTranscriptDeadline = <T>(
  requestSignal: AbortSignal,
  run: (signal: AbortSignal, checkDeadline: () => void) => Result<T> | Promise<Result<T>>,
): Promise<Result<T>> =>
  runWithDeadline(
    requestSignal,
    {
      timeoutMs: TRANSCRIPT_TIMEOUT_MS,
      createTimeoutFailure: (timeoutMs) =>
        failure(EN.TRANSCRIPT_TIMEOUT, { params: { timeoutMs } }),
    },
    run,
  )
