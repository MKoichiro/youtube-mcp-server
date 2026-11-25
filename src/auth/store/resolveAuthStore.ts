import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import type { AuthStore } from './authStore.ts'
import { createWindowsAuthStore } from './windows/createWindowsAuthStore.ts'
import { wslAuthStore } from './wsl/wslAuthStore.ts'

/**
 * Node.js の実行環境に応じて，Google 連携記録の保管庫を選ぶ．
 *
 * @returns Windows では DPAPI，WSL2 を含む Linux では Secret Service を使う保管庫．
 * 対応する実装がなければ `AUTH_STORE_UNAVAILABLE` を返す．保管庫へのアクセスは読み出し・更新時に行う．
 */
export const resolveAuthStore = (): Result<AuthStore> => {
  switch (process.platform) {
    case 'win32':
      return success(createWindowsAuthStore())
    case 'linux':
      return success(wslAuthStore)
    default:
      return failure(EN.AUTH_STORE_UNAVAILABLE)
  }
}
