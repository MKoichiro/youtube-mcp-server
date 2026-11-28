import { createWriteStream } from 'node:fs'
import { chmod, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { checkBinaryChecksum } from '#src/ytDlp/binary/checkBinaryChecksum'
import type { YtDlpRelease } from '#src/ytDlp/binary/release'

/**
 * Creates a private download directory beside the final destination.
 *
 * @param cacheDirectory - Directory where the release binary will be installed.
 * @returns Temporary directory path and asynchronous cleanup that removes its contents.
 * @throws Rejects if the cache or temporary directory cannot be created.
 */
const createDownloadDirectory = async (cacheDirectory: string) => {
  await mkdir(cacheDirectory, { recursive: true, mode: 0o700 })
  const path = await mkdtemp(join(cacheDirectory, '.download-'))
  return {
    path,
    [Symbol.asyncDispose]: () => rm(path, { recursive: true, force: true }),
  }
}

/**
 * Downloads the pinned yt-dlp release, verifies its SHA-256 digest, and moves it into place.
 *
 * @param release - Pinned download URL, asset name, and expected digest.
 * @param binaryPath - Final binary path determined by resolveBinaryPath().
 * @param signal - Signal from ensureBinary for cancelling the shared download.
 * @returns Success after installation, or TRANSCRIPT_PREPARATION_FAILED for a bad HTTP status, missing body, or digest mismatch.
 * @throws The abort reason or a network, filesystem, or temporary directory cleanup error.
 */
export const downloadVerifiedBinary = async (
  release: YtDlpRelease,
  binaryPath: string,
  signal: AbortSignal,
): Promise<Result<void>> => {
  signal.throwIfAborted()
  try {
    // Leaving this block also removes files left in the temporary directory.
    await using directory = await createDownloadDirectory(dirname(binaryPath))
    const temporaryPath = join(directory.path, release.fileName)

    const response = await fetch(release.downloadUrl, { signal })
    if (!response.ok) {
      // Discard HTTP error bodies and preserve the status even if disposal fails.
      await response.body?.cancel().catch(() => undefined)
      return failure(EN.TRANSCRIPT_PREPARATION_FAILED, { cause: { httpStatus: response.status } })
    }
    if (response.body === null) {
      return failure(EN.TRANSCRIPT_PREPARATION_FAILED)
    }

    // Open exclusively for creation and wait for the streamed write to complete.
    const output = createWriteStream(temporaryPath, { flags: 'wx', mode: 0o600 })
    const input = Readable.fromWeb(response.body, { signal })
    await pipeline(input, output, { signal })

    const status = await checkBinaryChecksum(temporaryPath, release.sha256, signal)
    if (status !== 'verified') {
      return failure(EN.TRANSCRIPT_PREPARATION_FAILED, { cause: { checksumStatus: status } })
    }

    // Grant the owner read, write, and execute permissions on Linux and macOS.
    if (process.platform !== 'win32') {
      await chmod(temporaryPath, 0o700)
    }
    signal.throwIfAborted()
    await rename(temporaryPath, binaryPath)
    return success(undefined)
  } finally {
    signal.throwIfAborted()
  }
}
