import { type Result, success } from '#src/result/index'

import type { WithAuthStoreWriteLock } from './authStore.ts'
import type { AuthStoreState } from './authStoreState.ts'
import { encodeAuthStoreState } from './authStoreStateCodec.ts'
import { readAuthStoreState } from './readAuthStoreState.ts'

/**
 * Read the latest state under the write lock, validate the proposed update and save it.
 *
 * @param withWriteLock - Serializes access to this OS user's store.
 * @param change - Receives the latest state or `null`. Returns the new state, `unchanged` to skip the write, or a failure.
 * @returns Success without a value after saving or skipping the write, or the original read, update or write failure.
 * @throws Propagates an exception from `change` after releasing the lock.
 */
export const updateAuthStoreState = (
  withWriteLock: WithAuthStoreWriteLock,
  change: (current: AuthStoreState | null) => Result<AuthStoreState | 'unchanged'>,
): Promise<Result<void>> =>
  withWriteLock(async (readRecord, writeRecord) => {
    const current = await readAuthStoreState(readRecord)
    if (!current.ok) {
      return current
    }

    const next = change(current.data)
    if (!next.ok) {
      return next
    }
    if (next.data === 'unchanged') {
      return success(undefined)
    }

    const encoded = encodeAuthStoreState(next.data)
    if (!encoded.ok) {
      return encoded
    }
    return writeRecord(encoded.data)
  })
