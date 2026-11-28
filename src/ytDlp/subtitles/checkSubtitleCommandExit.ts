import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import type { runYtDlp } from '#src/ytDlp/process/runYtDlp'

type YtDlpResult = Awaited<ReturnType<typeof runYtDlp>['result']>

/**
 * Checks the exit status of the yt-dlp subtitle command.
 *
 * @param stage - Use list for track discovery or download for fetching the selected subtitle file.
 * @param output - Exit status and output from runYtDlp's result.
 * @returns Success for exit code zero with no exit signal.
 * Otherwise, a stage-specific failure with exit code, signal, and stderr in the cause.
 */
export const checkSubtitleCommandExit = (
  stage: 'list' | 'download',
  { exitCode, exitSignal, stderr }: YtDlpResult,
): Result<void> => {
  if (exitCode === 0 && exitSignal === null) {
    return success(undefined)
  }

  const name = stage === 'list' ? EN.TRANSCRIPT_LIST_FAILED : EN.TRANSCRIPT_DOWNLOAD_FAILED
  return failure(name, { cause: { exitCode, exitSignal, stderr } })
}
