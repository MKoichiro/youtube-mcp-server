import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import type { AuthStore } from './authStore.ts'
import { createWindowsAuthStore } from './windows/createWindowsAuthStore.ts'
import { wslAuthStore } from './wsl/wslAuthStore.ts'

/**
 * Choose the authorization store for the current Node.js platform.
 *
 * @returns The Windows DPAPI store, the Linux Secret Service store (including WSL2), or an unsupported-platform failure.
 * Access to the selected store is deferred until a read or write.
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
