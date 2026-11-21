import { addAbortListener } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'

import { observeYtDlpProcess } from '#src/ytDlp/process/observeYtDlpProcess'
import { signalRunningYtDlpGroup } from '#src/ytDlp/process/signalRunningYtDlpGroup'
import { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'
import { terminateWindowsYtDlpTree } from '#src/ytDlp/process/terminateWindowsYtDlpTree'

const TERM_GRACE_MS = 500
const STOP_WAIT_MS = 2_000

/**
 * @param closed - 子プロセスと入出力が閉じたときに完了する Promise．
 * @param timeoutMs - close の通知を待つ時間（ミリ秒）．
 * @returns 時間内に close が届いた場合は true．
 */
const waitForClose = async (closed: Promise<unknown>, timeoutMs: number) => {
  const timer = new AbortController()
  try {
    return await Promise.race([
      closed.then(() => true),
      delay(timeoutMs, false, { signal: timer.signal }),
    ])
  } finally {
    timer.abort()
  }
}

/**
 * @param child - この要求のために起動した yt-dlp．
 * @param closed - 起動直後から監視している close の通知．
 * @returns 直接起動した子と入出力の終了を確認したら完了する．
 * @throws 停止要求に失敗した場合，または終了を確認できなかった場合のエラー．
 */
const stopAfterFailure = async (
  child: ReturnType<typeof startYtDlpProcess>,
  closed: Promise<unknown>,
) => {
  try {
    if (process.platform === 'win32') {
      await terminateWindowsYtDlpTree(child, STOP_WAIT_MS)
    } else if (signalRunningYtDlpGroup(child, 'SIGTERM') === 'sent') {
      if (await waitForClose(closed, TERM_GRACE_MS)) {
        return
      }
      // 親がまだ動いていれば，同じグループに強制終了を要求する．
      if (signalRunningYtDlpGroup(child, 'SIGKILL') === 'leader-exited') {
        throw new Error('yt-dlp exited before forced group termination could be requested')
      }
    }

    if (!(await waitForClose(closed, STOP_WAIT_MS))) {
      throw new Error('Could not confirm yt-dlp process closure')
    }
  } finally {
    // 子孫がパイプを保持していても，MCP 側の読み取り待ちを解放する．
    child.stdout.destroy()
    child.stderr.destroy()
  }
}

/**
 * 準備済みの yt-dlp を 1 回起動し，出力・終了と要求全体の中止を監視する．
 *
 * @param binaryPath - この字幕要求で prepareBinary が返した絶対パス．
 * @param args - 字幕一覧の取得や字幕の保存に使う引数．
 * @param limits - 標準出力と標準エラーにそれぞれ許す最大バイト数．
 * @param signal - 準備から使い続けている，字幕要求全体のキャンセル・期限のシグナル．
 * @returns result は両出力と終了状態を返す．cleanup は終了確認の成否を別に返す．
 * @throws 起動前に中止されていればその理由．起動後の中止や読み取り失敗は result に届く．
 */
export const runYtDlp = (
  binaryPath: string,
  args: readonly string[],
  limits: { stdoutBytes: number; stderrBytes: number },
  signal: AbortSignal,
) => {
  signal.throwIfAborted()
  const child = startYtDlpProcess(binaryPath, args)
  const observed = observeYtDlpProcess(child, limits)

  let listener: Disposable | undefined
  const interrupted = new Promise<void>((resolve) => {
    listener = addAbortListener(signal, () => resolve())
  }).then((): never => {
    throw signal.reason
  })
  const result = Promise.race([observed.result, interrupted]).finally(() => {
    listener?.[Symbol.dispose]()
    // 結果確定時に中止されていれば，要求全体の中止理由を優先する．
    signal.throwIfAborted()
  })

  const cleanup = result.then(
    () => ({ status: 'closed' as const }),
    async () => {
      try {
        await stopAfterFailure(child, observed.closed)
        return { status: 'closed' as const }
      } catch (cause) {
        return { status: 'unconfirmed' as const, cause }
      }
    },
  )
  return { result, cleanup }
}
