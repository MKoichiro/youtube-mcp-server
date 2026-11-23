import { failure } from '#lib/result/index'
import type { WithAuthStoreWriteLock } from '#src/auth/updateAuthStoreState'

import { acquireWindowsAuthStoreWriteLock } from './acquireWindowsAuthStoreWriteLock.ts'
import { createWindowsAuthStoreReader } from './createWindowsAuthStoreReader.ts'
import { createWindowsAuthStoreWriter } from './createWindowsAuthStoreWriter.ts'
import { unprotectWindowsAuthRecord } from './windowsAuthStoreProtection.ts'

/**
 * 同じ Windows 保管庫を使う読み出し関数と，ロックを保持して更新する関数を作る．
 *
 * @param localAppData - 保管先の起点となる絶対パス．省略時は作成時点の `LOCALAPPDATA` を使う．
 * @returns `readAuthStoreState` に渡す `readRecord` と，`updateAuthStoreState` に渡す `withWriteLock`．
 */
export const createWindowsAuthStore = (localAppData = process.env.LOCALAPPDATA ?? '') => {
  const readRecord = createWindowsAuthStoreReader(unprotectWindowsAuthRecord, localAppData)
  const writeRecord = createWindowsAuthStoreWriter(localAppData)

  const withWriteLock: WithAuthStoreWriteLock = async (operation) => {
    const acquired = await acquireWindowsAuthStoreWriteLock(localAppData)
    await using lock = acquired.ok ? acquired.data : null
    if (lock === null) {
      return failure('unavailable')
    }
    // 操作の完了を待ってからこのスコープを抜け，ロックを解放する．
    return await operation(readRecord, writeRecord)
  }

  return { readRecord, withWriteLock }
}
