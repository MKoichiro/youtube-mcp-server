// cspell:words taskkill
import { execFile } from 'node:child_process'
import { win32 } from 'node:path'
import { promisify } from 'node:util'

import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'

const execFileAsync = promisify(execFile)

/**
 * Windows で，実行中の yt-dlp とそこから起動された子プロセスの強制終了を要求する．
 *
 * @param child - startYtDlpProcess がこの字幕要求のために起動した子プロセス．
 * @param timeoutMs - taskkill 自身に終了を要求するまでの時間（ミリ秒）．
 * @returns sent は taskkill が正常終了，absent は PID 未割当，
 * leader-exited は yt-dlp 自身の終了をすでに検知し，要求を送らなかったことを表す．
 * @throws 実行環境・PID・待ち時間が不正な場合，または taskkill の起動・実行に失敗した場合のエラー．
 */
export const terminateWindowsYtDlpTree = async (
  child: ReturnType<typeof startYtDlpProcess>,
  timeoutMs: number,
): Promise<'sent' | 'absent' | 'leader-exited'> => {
  if (process.platform !== 'win32') {
    throw new Error('Windows process tree termination requires Windows')
  }

  const pid = child.pid
  if (pid === undefined) {
    return 'absent'
  }
  if (!Number.isSafeInteger(pid) || pid <= 1) {
    throw new RangeError(`Invalid yt-dlp process ID: ${pid}`)
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    // 終了が分かっている親の PID は，再び停止対象に指定しない．
    return 'leader-exited'
  }

  // 0 は execFile のタイムアウト無効を意味する．Node.js のタイマーで扱える正の整数に限る．
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
    throw new RangeError(`Invalid taskkill timeout: ${timeoutMs}`)
  }
  const systemRoot = process.env.SystemRoot
  if (!systemRoot || !win32.isAbsolute(systemRoot) || win32.parse(systemRoot).root.length <= 1) {
    throw new Error('Could not determine the absolute Windows system root')
  }

  // Windows のシステムディレクトリにある taskkill.exe を，シェルを介さず直接起動する．
  const taskkillPath = win32.join(systemRoot, 'System32', 'taskkill.exe')
  await execFileAsync(taskkillPath, ['/PID', String(pid), '/T', '/F'], {
    shell: false,
    windowsHide: true,
    timeout: timeoutMs,
  })
  return 'sent'
}
