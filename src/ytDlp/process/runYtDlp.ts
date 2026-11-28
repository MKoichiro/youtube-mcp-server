import { addAbortListener } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'

import { observeYtDlpProcess } from '#src/ytDlp/process/observeYtDlpProcess'
import { signalRunningYtDlpGroup } from '#src/ytDlp/process/signalRunningYtDlpGroup'
import { startYtDlpProcess } from '#src/ytDlp/process/startYtDlpProcess'
import { terminateWindowsYtDlpTree } from '#src/ytDlp/process/terminateWindowsYtDlpTree'

const TERM_GRACE_MS = 500
const STOP_WAIT_MS = 2_000

/**
 * Waits for child and stream closure up to the given deadline.
 *
 * @param closed - Promise that settles when the child and its streams close.
 * @param timeoutMs - Maximum time to wait for close in milliseconds.
 * @returns True if close was observed within the timeout.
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
 * Requests termination after a command failure and confirms closure.
 *
 * @param child - The yt-dlp process started for this request.
 * @param closed - Close notification observed since process startup.
 * @returns Resolves once the directly spawned child and its streams have closed.
 * @throws Rejects if the stop request fails or closure cannot be confirmed.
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
      // If the leader still runs, force termination of the same group.
      if (signalRunningYtDlpGroup(child, 'SIGKILL') === 'leader-exited') {
        throw new Error('yt-dlp exited before forced group termination could be requested')
      }
    }

    if (!(await waitForClose(closed, STOP_WAIT_MS))) {
      throw new Error('Could not confirm yt-dlp process closure')
    }
  } finally {
    // Release pending reads even if descendants still hold the pipes open.
    child.stdout.destroy()
    child.stderr.destroy()
  }
}

/**
 * Runs the prepared yt-dlp once, observing output, closure, and cancellation of the request.
 *
 * @param binaryPath - Absolute path returned by prepareBinary for this subtitle request.
 * @param args - Arguments for listing subtitles or saving the selected track.
 * @param limits - Independent maximum byte counts for stdout and stderr.
 * @param signal - Signal shared with preparation for request cancellation and deadline expiry.
 * @returns The result promise reports output and exit status. Cleanup separately reports whether termination was confirmed.
 * After startup, cancellation and read failures reject result.
 * @throws The abort reason if already cancelled, or a synchronous process startup error.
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
    // Prefer the request's abort reason if it is already aborted when the result settles.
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
