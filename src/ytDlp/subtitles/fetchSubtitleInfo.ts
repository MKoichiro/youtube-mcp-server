import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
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
 * 異常終了時は終了コード・終了シグナル・標準エラーを Error.cause に保持する．
 *
 * @param binaryPath - prepareBinary が返した実行ファイルの絶対パス．
 * @param videoId - 今回要求する，正規化済みの動画 ID．
 * @param signal - 実行ファイルの準備から使い続ける，字幕要求全体の中止・期限のシグナル．
 * @returns 一覧の結果を返す result と，終了確認の成否を返す cleanup の 2 つの Promise を持つオブジェクト．
 * @throws 起動前に中止されていればその理由．起動時の同期的な失敗もそのまま伝える．
 * 起動後の取得・解析失敗や中止は result の拒否として伝える．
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
    .then(({ exitCode, exitSignal, stdout, stderr }) => {
      signal.throwIfAborted()
      if (exitCode !== 0 || exitSignal !== null) {
        throw new Error('yt-dlp failed to retrieve subtitle information', {
          cause: { exitCode, exitSignal, stderr },
        })
      }
      return parseSubtitleInfo(stdout, videoId)
    })
    .finally(() => {
      signal.throwIfAborted()
    })

  return { result, cleanup: running.cleanup }
}
