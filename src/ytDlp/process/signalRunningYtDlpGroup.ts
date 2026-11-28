import type { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'

/**
 * Sends a termination signal to the running yt-dlp process group on WSL, Linux, or macOS.
 *
 * @param child - The child started by startYtDlpProcess in a separate group for this request.
 * @param signal - SIGTERM for graceful shutdown or SIGKILL for forced termination.
 * @returns 'sent' after delivery, 'absent' if no process was assigned,
 * or 'leader-exited' if the leader had already exited and the signal was skipped.
 * @throws An error on Windows, for an invalid PID, or if signal delivery fails for a reason other than a missing process.
 */
export const signalRunningYtDlpGroup = (
  child: ReturnType<typeof startYtDlpProcess>,
  signal: 'SIGTERM' | 'SIGKILL',
): 'sent' | 'absent' | 'leader-exited' => {
  if (process.platform === 'win32') {
    throw new Error('POSIX process group signals are unavailable on Windows')
  }

  const pid = child.pid
  if (pid === undefined) {
    return 'absent'
  }
  // Zero and minus one have special meanings for signal delivery. Only use an ordinary child PID.
  if (!Number.isSafeInteger(pid) || pid <= 1) {
    throw new RangeError(`Invalid yt-dlp process ID: ${pid}`)
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    // An exited leader's old PID could now refer to an unrelated group.
    return 'leader-exited'
  }

  try {
    // A detached child's PID is its group ID. Negating it addresses the group.
    process.kill(-pid, signal)
    return 'sent'
  } catch (error) {
    // The target may disappear between the check and the signal. Propagate other errors.
    if (error instanceof Error && 'code' in error && error.code === 'ESRCH') {
      return 'absent'
    }
    throw error
  }
}
