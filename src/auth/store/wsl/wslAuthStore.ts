import type { AuthStore, WithAuthStoreWriteLock } from '#src/auth/store/authStore'

import { acquireWslAuthStoreWriteLock } from './acquireWslAuthStoreWriteLock.ts'
import { createWslAuthStoreWriter } from './createWslAuthStoreWriter.ts'
import { findWslAuthStoreItem } from './findWslAuthStoreItem.ts'
import { readWslAuthStoreRecord } from './readWslAuthStoreRecord.ts'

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
  const readRecord = () => readWslAuthStoreRecord(location.data)
  const writeRecord = createWslAuthStoreWriter(location.data, lock)
  return await operation(readRecord, writeRecord)
}

/** WSL2 の連携記録を読む関数と，読み直しから保存完了まで排他を保つ更新用の関数． */
export const wslAuthStore: AuthStore = { readRecord: () => readWslAuthStoreRecord(), withWriteLock }
