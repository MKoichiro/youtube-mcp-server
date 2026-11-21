import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import type { runYtDlp } from '#src/ytDlp/process/runYtDlp'

type YtDlpResult = Awaited<ReturnType<typeof runYtDlp>['result']>

/**
 * 字幕取得に使った yt-dlp の終了状態を確認する．
 *
 * @param stage - 一覧取得なら list，選択した字幕の本文取得なら download．
 * @param output - runYtDlp の result が返した終了状態と出力．
 * @returns 終了コードが 0 で終了シグナルがなければ成功．
 * それ以外は取得段階に対応する失敗を返し，終了コード・終了シグナル・標準エラーを cause に保持する．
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
