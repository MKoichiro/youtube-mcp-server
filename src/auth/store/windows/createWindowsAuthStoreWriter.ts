import { randomUUID } from 'node:crypto'
import { mkdir, open, rename, stat, unlink } from 'node:fs/promises'
import { win32 } from 'node:path'

import type { WriteAuthStoreRecord } from '#src/auth/store/authStore'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'

import { resolveWindowsAuthStorePath } from './createWindowsAuthStoreReader.ts'
import { protectWindowsAuthRecord } from './windowsAuthStoreProtection.ts'

/**
 * Create a writer that encrypts the record and atomically replaces the Windows store file.
 *
 * @param localAppData - Absolute application data directory used by the reader. Defaults to `LOCALAPPDATA`.
 * @returns A writer to call under the lock. It reports success after the complete ciphertext replaces the destination.
 */
export const createWindowsAuthStoreWriter = (
  localAppData = process.env.LOCALAPPDATA ?? '',
): WriteAuthStoreRecord => {
  const recordPath = resolveWindowsAuthStorePath(localAppData)

  return async (text) => {
    if (process.platform !== 'win32' || recordPath === undefined) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    const encrypted = await protectWindowsAuthRecord(text)
    if (!encrypted.ok) {
      return encrypted
    }
    if (encrypted.data.length === 0) {
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }

    let ownedTempPath: string | undefined
    try {
      if (!(await stat(localAppData)).isDirectory()) {
        return failure(EN.AUTH_STORE_UNAVAILABLE)
      }
      await mkdir(win32.dirname(recordPath), { recursive: true })
      const tempPath = `${recordPath}.${randomUUID()}.tmp`

      // Limit the handle's lifetime so the temporary file is closed before the rename.
      {
        await using file = await open(tempPath, 'wx')
        ownedTempPath = tempPath
        await file.writeFile(encrypted.data)
        await file.sync()
      }
      await rename(tempPath, recordPath)
      return success(undefined)
    } catch {
      // Clean up only a temporary file created by this attempt. Preserve the existing record.
      if (ownedTempPath !== undefined) {
        await unlink(ownedTempPath).catch(() => undefined)
      }
      return failure(EN.AUTH_STORE_UNAVAILABLE)
    }
  }
}
