import { addAbortListener } from 'node:events'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import { downloadVerifiedBinary } from '#src/ytDlp/binary/downloadVerifiedBinary'
import type { YtDlpRelease } from '#src/ytDlp/binary/release'
import { resolveBinaryPath } from '#src/ytDlp/binary/resolveBinaryPath'
import { resolveCurrentYtDlpRelease } from '#src/ytDlp/binary/resolveCurrentYtDlpRelease'

type Preparation = {
  readonly controller: AbortController
  readonly result: Promise<Result<string>>
  waitingRequests: number
}

// Keyed by absolute binary path. Entries are removed when preparation finishes.
const preparations = new Map<string, Preparation>()

/**
 * Verifies the pinned binary and downloads it only when necessary.
 *
 * @param release - Release asset to prepare.
 * @param binaryPath - Absolute path at which to verify or install the binary.
 * @param signal - Signal aborted when every request waiting on this preparation has left.
 * @returns The prepared path or the failure result returned by the download.
 * @throws Rejects on cancellation or if the binary cannot be read, downloaded, installed, or executed.
 */
const ensureBinary = async (
  release: YtDlpRelease,
  binaryPath: string,
  signal: AbortSignal,
): Promise<Result<string>> => {
  const status = await checkBinaryChecksum(binaryPath, release.sha256, signal)
  if (status !== 'verified') {
    const downloaded = await downloadVerifiedBinary(release, binaryPath, signal)
    signal.throwIfAborted()
    if (!downloaded.ok) {
      return downloaded
    }
  }
  if (process.platform !== 'win32') {
    await access(binaryPath, constants.X_OK)
  }
  signal.throwIfAborted()
  return success(binaryPath)
}

/**
 * Registers preparation so other requests for the same destination can join it.
 *
 * @param release - Release asset to prepare.
 * @param binaryPath - Destination identifying this in-flight preparation.
 * @returns The shared result promise, abort controller, and waiter count.
 */
const startPreparation = (release: YtDlpRelease, binaryPath: string): Preparation => {
  const controller = new AbortController()
  const result = ensureBinary(release, binaryPath, controller.signal).finally(() => {
    preparations.delete(binaryPath)
  })
  const preparation = { controller, result, waitingRequests: 0 }
  preparations.set(binaryPath, preparation)
  return preparation
}

/**
 * Waits for shared preparation to finish or for this request to be aborted.
 *
 * @param result - Result promise for the shared preparation.
 * @param signal - Signal for this request's cancellation or deadline.
 * @returns The shared result if preparation finishes while this request is waiting.
 * @throws The request's abort reason or the underlying preparation error.
 */
const waitForPreparation = async (result: Preparation['result'], signal: AbortSignal) => {
  let listener: Disposable | undefined
  const interrupted = new Promise<void>((resolve) => {
    listener = addAbortListener(signal, () => resolve())
  })
  try {
    // Stop waiting when either preparation completes or this request is aborted.
    await Promise.race([result, interrupted])
  } finally {
    listener?.[Symbol.dispose]()
    signal.throwIfAborted()
  }
  // On abort, the finally block throws. Otherwise the shared result is ready.
  return result
}

/**
 * Prepares the pinned yt-dlp binary for a new subtitle request.
 *
 * @param signal - Signal for cancellation or deadline expiry of the whole subtitle request.
 * @returns The absolute path of the prepared binary on success.
 * Returns TRANSCRIPT_PREPARATION_FAILED if the asset or destination is unknown or the verified download fails.
 * @throws Rejects on cancellation or errors while resolving the environment, downloading, or verifying the binary.
 */
export const prepareBinary = async (signal: AbortSignal): Promise<Result<string>> => {
  const release = await resolveCurrentYtDlpRelease(signal)
  signal.throwIfAborted()
  if (release === undefined) {
    return failure(EN.TRANSCRIPT_PREPARATION_FAILED)
  }
  const binaryPath = resolveBinaryPath(release)
  if (binaryPath === undefined) {
    return failure(EN.TRANSCRIPT_PREPARATION_FAILED)
  }

  for (;;) {
    const preparation = preparations.get(binaryPath) ?? startPreparation(release, binaryPath)
    preparation.waitingRequests += 1
    try {
      const prepared = await waitForPreparation(preparation.result, signal)
      signal.throwIfAborted()
      return prepared
    } catch (error) {
      signal.throwIfAborted()
      if (!preparation.controller.signal.aborted) {
        throw error
      }
      // If a new request arrives just after all waiters leave, let cleanup finish before starting again.
    } finally {
      preparation.waitingRequests -= 1
      // Keep the shared download running while another request still needs it.
      if (preparation.waitingRequests === 0 && preparations.get(binaryPath) === preparation) {
        preparation.controller.abort()
      }
    }
  }
}
