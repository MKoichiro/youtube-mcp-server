import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { checkSubtitleCommandExit } from '#src/ytDlp/subtitles/checkSubtitleCommandExit'
import { parseSubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'

// 一覧 JSON と診断出力の上限．実測に応じて調整する検証開始値．
const STDOUT_LIMIT_BYTES = 16 * 1024 * 1024
const STDERR_LIMIT_BYTES = 1024 * 1024

/**
 * 準備済みの yt-dlp で動画 1 本の字幕一覧を取得し，正常終了した出力を検証する．
 *
 * @remarks
 * simulate を指定し，字幕候補の情報を得るための通信だけを行う．
 * result と cleanup を分け，中止の通知と，子プロセス・入出力の終了確認を独立して受け取れるようにする．
 * 異常終了時は終了コード・終了シグナル・標準エラーを AppError の cause に保持する．
 *
 * @param binaryPath - prepareBinary が返した実行ファイルの絶対パス．
 * @param videoId - 今回要求する，正規化済みの動画 ID．
 * @param signal - 実行ファイルの準備から使い続ける，字幕要求全体の中止・期限のシグナル．
 * @returns result は検証済みの一覧を持つ成功，またはコマンドの異常終了や一覧の不正を表す失敗を返す．
 * cleanup は子プロセスと入出力の終了確認の成否を返す．
 * @throws 起動前に中止されていればその理由．起動時の同期的な失敗もそのまま伝える．
 * 起動後の中止，出力の読み取り失敗，解析中の想定外の例外は result の拒否として伝える．
 */
export const fetchSubtitleInfo = (binaryPath: string, videoId: string, signal: AbortSignal) => {
  const running = runYtDlp(
    binaryPath,
    [
      '--simulate',
      '--dump-single-json',
      '--write-subs',
      '--write-auto-subs',
      `https://www.youtube.com/watch?v=${videoId}`,
    ],
    { stdoutBytes: STDOUT_LIMIT_BYTES, stderrBytes: STDERR_LIMIT_BYTES },
    signal,
  )

  const result = running.result
    .then((output) => {
      signal.throwIfAborted()
      const exit = checkSubtitleCommandExit('list', output)
      if (!exit.ok) {
        return exit
      }
      return parseSubtitleInfo(output.stdout, videoId)
    })
    .finally(() => {
      signal.throwIfAborted()
    })

  return { result, cleanup: running.cleanup }
}
