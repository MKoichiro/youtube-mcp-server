import { vi } from 'vitest'

import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'

/** 操作ごとの成功型を保持し，ロックの呼び出し・差し替えを Vitest で検証できるようにする． */
export const mockAuthStoreWriteLock = (implementation: WithAuthStoreWriteLock) => {
  // 既存のモックを渡す場合も，今回のロック呼び出しを別の関数として追跡する．
  const holder: { withWriteLock: WithAuthStoreWriteLock } = {
    withWriteLock: (operation) => implementation(operation),
  }
  vi.spyOn(holder, 'withWriteLock').mockImplementation(implementation)
  return vi.mocked(holder.withWriteLock)
}
