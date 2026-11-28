// cspell:words taskkill
import { execFile } from 'node:child_process'
import { win32 } from 'node:path'
import { promisify } from 'node:util'

import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'

const execFileAsync = promisify(execFile)

/**
 * Requests forced termination of yt-dlp and its descendants on Windows.
 *
 * @param child - Child started by startYtDlpProcess for this request.
 * @param timeoutMs - Milliseconds before requesting termination of taskkill itself.
 * @returns 'sent' when taskkill succeeds, 'absent' when no PID was assigned,
 * or 'leader-exited' when the child had already exited and no request was sent.
 * @throws Rejects on an unsupported platform, an invalid PID, timeout, or system root, or a taskkill failure.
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
    // Skip the old PID once the leader has exited.
    return 'leader-exited'
  }

  // A zero timeout disables the execFile timeout. Require a positive integer supported by Node timers.
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647) {
    throw new RangeError(`Invalid taskkill timeout: ${timeoutMs}`)
  }
  const systemRoot = process.env.SystemRoot
  if (!systemRoot || !win32.isAbsolute(systemRoot) || win32.parse(systemRoot).root.length <= 1) {
    throw new Error('Could not determine the absolute Windows system root')
  }

  // Launch taskkill.exe directly from the Windows system directory without a shell.
  const taskkillPath = win32.join(systemRoot, 'System32', 'taskkill.exe')
  await execFileAsync(taskkillPath, ['/PID', String(pid), '/T', '/F'], {
    shell: false,
    windowsHide: true,
    timeout: timeoutMs,
  })
  return 'sent'
}
