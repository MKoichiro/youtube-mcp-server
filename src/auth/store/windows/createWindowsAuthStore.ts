import type { AuthStore, WithAuthStoreWriteLock } from '#src/auth/store/authStore'

import { acquireWindowsAuthStoreWriteLock } from './acquireWindowsAuthStoreWriteLock.ts'
import { createWindowsAuthStoreReader } from './createWindowsAuthStoreReader.ts'
import { createWindowsAuthStoreWriter } from './createWindowsAuthStoreWriter.ts'
import { unprotectWindowsAuthRecord } from './windowsAuthStoreProtection.ts'

/**
 * Create a reader and an exclusive update operation for the same Windows store.
 *
 * @param localAppData - Absolute base directory. Defaults to `LOCALAPPDATA` at creation time.
 * @returns A store with a record reader and a write lock for state updates.
 */
export const createWindowsAuthStore = (
  localAppData = process.env.LOCALAPPDATA ?? '',
): AuthStore => {
  const readRecord = createWindowsAuthStoreReader(unprotectWindowsAuthRecord, localAppData)
  const writeRecord = createWindowsAuthStoreWriter(localAppData)

  /**
   * Hold the Windows store lock for the duration of one operation.
   *
   * @param operation - Reads or writes under the acquired lock.
   * @returns The operation result, or a failure if the lock cannot be acquired.
   * @throws Propagates an exception from the operation after releasing the lock.
   */
  const withWriteLock: WithAuthStoreWriteLock = async (operation) => {
    const acquired = await acquireWindowsAuthStoreWriteLock(localAppData)
    if (!acquired.ok) {
      return acquired
    }

    await using lock = acquired.data
    void lock
    // Await the operation inside this scope so the lock covers the entire update.
    return await operation(readRecord, writeRecord)
  }

  return { readRecord, withWriteLock }
}
