import { failure, type Result, success } from '#lib/result/index'

import type { ReadAuthStoreRecord } from './readAuthStoreState.ts'
import type { WithAuthStoreWriteLock } from './updateAuthStoreState.ts'
import { createWindowsAuthStore } from './windows/createWindowsAuthStore.ts'
import { wslAuthStore } from './wsl/wslAuthStore.ts'

/** OS ごとの保管庫が提供する，Google 連携記録の読み出しと排他更新の入口． */
export type AuthStore = {
  readonly readRecord: ReadAuthStoreRecord
  readonly withWriteLock: WithAuthStoreWriteLock
}

/**
 * Node.js の実行環境に応じて，Google 連携記録の保管庫を選ぶ．
 *
 * @returns Windows では DPAPI，WSL2 を含む Linux では Secret Service を使う保管庫．
 * 対応する実装がなければ `unavailable` を返す．保管庫へのアクセスは読み出し・更新時に行う．
 */
export const resolveAuthStore = (): Result<AuthStore, 'unavailable'> => {
  switch (process.platform) {
    case 'win32':
      return success(createWindowsAuthStore())
    case 'linux':
      return success(wslAuthStore)
    default:
      return failure('unavailable')
  }
}
