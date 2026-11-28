import { readFile, stat } from 'node:fs/promises'
import { win32 } from 'node:path'

import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Locate the DPAPI ciphertext under the user's local application data directory.
 *
 * @param localAppData - Absolute Windows application data directory.
 * @returns The ciphertext file path, or `undefined` if the path lacks an absolute drive or network root.
 */
export const resolveWindowsAuthStorePath = (localAppData: string): string | undefined => {
  if (!win32.isAbsolute(localAppData) || win32.parse(localAppData).root.length <= 1) {
    return undefined
  }
  return win32.join(localAppData, 'youtube-mcp-server', 'auth', 'state.dpapi')
}

/**
 * Create a reader that loads and decrypts the Windows file on each call.
 *
 * @param unprotect - Decrypts the ciphertext for the current user and returns UTF-8 JSON or a store failure.
 * @param localAppData - Absolute application data directory. Defaults to `LOCALAPPDATA`.
 * @returns A reader for the decrypted record, `null` if absent, or a store failure.
 */
export const createWindowsAuthStoreReader = (
  unprotect: (ciphertext: Buffer) => Promise<Result<string>>,
  localAppData = process.env.LOCALAPPDATA ?? '',
): ReadAuthStoreRecord => {
  const recordPath = resolveWindowsAuthStorePath(localAppData)

  return async () => {
    if (process.platform !== 'win32' || recordPath === undefined) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    let ciphertext: Buffer
    try {
      ciphertext = await readFile(recordPath)
    } catch (cause) {
      if (
        typeof cause === 'object' &&
        cause !== null &&
        'code' in cause &&
        cause.code === 'ENOENT'
      ) {
        // An unavailable drive or user directory is a store failure, even if the file itself is missing.
        const rootAvailable = await stat(localAppData).then(
          (entry) => entry.isDirectory(),
          () => false,
        )
        if (rootAvailable) {
          return success(null)
        }
      }
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    if (ciphertext.length === 0) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
    return unprotect(ciphertext)
  }
}
