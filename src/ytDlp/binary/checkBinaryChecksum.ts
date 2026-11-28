import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { type FileHandle, open } from 'node:fs/promises'

/**
 * Whether the cached file is missing, has a different checksum, or matches.
 *
 * @inline
 */
export type BinaryChecksumStatus = 'missing' | 'mismatch' | 'verified'

/**
 * Opens the file read-only for checksum verification.
 *
 * @param binaryPath - Path of the file to verify.
 * @returns An open handle, or undefined if the file or a parent directory is missing.
 * @throws Propagates other open errors, such as insufficient permissions.
 */
const openBinaryIfPresent = async (binaryPath: string): Promise<FileHandle | undefined> => {
  // On platforms such as Linux, opening a named pipe must not wait for a writer.
  const flags =
    process.platform === 'win32' ? constants.O_RDONLY : constants.O_RDONLY | constants.O_NONBLOCK
  try {
    return await open(binaryPath, flags)
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

/**
 * Verifies the cached yt-dlp binary against the pinned release's SHA-256 digest.
 *
 * @param binaryPath - Path of the file to verify.
 * @param expectedSha256 - Expected lowercase hexadecimal digest from getYtDlpRelease().
 * @param signal - Signal carrying transcript cancellation or deadline expiry.
 * @returns 'missing' for an absent file, 'mismatch' for a different digest, or 'verified' for a match.
 * @throws The abort reason, an error if the path is not a regular file, or a filesystem error.
 */
export const checkBinaryChecksum = async (
  binaryPath: string,
  expectedSha256: string,
  signal: AbortSignal,
): Promise<BinaryChecksumStatus> => {
  signal.throwIfAborted()
  try {
    await using file = await openBinaryIfPresent(binaryPath)
    if (file === undefined) {
      return 'missing'
    }
    if (!(await file.stat()).isFile()) {
      throw new Error('Expected a regular file for the yt-dlp checksum')
    }

    const hashCalculator = createHash('sha256')
    // Reuse a 64 KiB buffer to hash the binary without loading it all into memory.
    const buffer = Buffer.alloc(64 * 1024)
    for (;;) {
      signal.throwIfAborted()
      const { bytesRead } = await file.read(buffer)
      if (bytesRead === 0) {
        break
      }
      hashCalculator.update(buffer.subarray(0, bytesRead))
    }

    return hashCalculator.digest('hex') === expectedSha256 ? 'verified' : 'mismatch'
  } finally {
    // Give cancellation precedence even if it occurs while reading or closing the file.
    signal.throwIfAborted()
  }
}
