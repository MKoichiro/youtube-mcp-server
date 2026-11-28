import type { AuthStore, WithAuthStoreWriteLock } from '#src/auth/store/authStore'

import { acquireWslAuthStoreWriteLock } from './acquireWslAuthStoreWriteLock.ts'
import { createWslAuthStoreWriter } from './createWslAuthStoreWriter.ts'
import { findWslAuthStoreItem } from './findWslAuthStoreItem.ts'
import { readWslAuthStoreRecord } from './readWslAuthStoreRecord.ts'

/**
 * Lock the WSL2 store and bind the reader and writer to the same item location.
 *
 * @param operation - Reads or writes the located record while the lock is held.
 * @returns The operation result, or a lock or location failure.
 * @throws Propagates an exception from the operation after releasing the lock.
 */
const withWriteLock: WithAuthStoreWriteLock = async (operation) => {
  const acquired = await acquireWslAuthStoreWriteLock()
  if (!acquired.ok) {
    return acquired
  }
  await using lock = acquired.data

  const location = await findWslAuthStoreItem()
  if (!location.ok) {
    return location
  }
  /**
   * Read the record located under the current write lock.
   *
   * @returns The stored text, `null` when absent, or a store failure.
   */
  const readRecord = () => readWslAuthStoreRecord(location.data)
  const writeRecord = createWslAuthStoreWriter(location.data, lock)
  return await operation(readRecord, writeRecord)
}

/** WSL2 store providing record reads and exclusive updates from rereading through persistence. */
export const wslAuthStore: AuthStore = { readRecord: () => readWslAuthStoreRecord(), withWriteLock }
