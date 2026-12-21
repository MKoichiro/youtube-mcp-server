import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, type Result } from '#src/result/index'
import { YtDlpOutputLimitError } from '#src/ytDlp/process/observeYtDlpProcess'

/**
 * Classifies output overflow and reports unconfirmed cleanup as soon as it settles.
 *
 * @param stage - Command that produced the result and cleanup promises.
 * @param command - Running list or download operation with independent cleanup.
 * @returns The result with output limit exceptions mapped to a stage-specific failure,
 * and a separate promise preserving the original cleanup state. Other errors reject result.
 */
export const observeSubtitleCommand = <
  T,
  Cleanup extends { readonly status: 'closed' | 'unconfirmed' },
>(
  stage: 'list' | 'download',
  command: { readonly result: Promise<Result<T>>; readonly cleanup: Promise<Cleanup> },
) => {
  const result = command.result.catch((cause: unknown) => {
    if (!(cause instanceof YtDlpOutputLimitError)) {
      throw cause
    }
    return failure(EN.TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE, {
      params: { stage, stream: cause.stream, limitBytes: cause.limitBytes },
      cause,
    })
  })
  const cleanup = command.cleanup.then((state) => {
    if (state.status === 'unconfirmed') {
      logger.warn('transcript.cleanup.unconfirmed', { params: { stage } })
    }
    return state
  })
  return { result, cleanup }
}
