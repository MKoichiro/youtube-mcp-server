import type { AuthStore } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { beginChannelRevocation } from './beginChannelRevocation.ts'
import { revokeGoogleRefreshToken } from './revokeGoogleRefreshToken.ts'
import { saveRevocationProgress } from './saveRevocationProgress.ts'

/**
 * この環境の全登録を使用停止にし，取り消し待ちの更新トークンを 1 件ずつ処理する．
 *
 * @param store - 使用停止の保存と，各トークンの読み直し・取り消し・進捗保存を直列化する保管庫．
 * @param signal - 端末からの中断シグナル．取り消しを確認した 1 件は，中断後も保存する．
 * @returns 全件完了または登録なしなら成功．失敗時は保管庫，中断，Google 取り消しのエラーを返す．
 */
export const runChannelLogout = async (
  store: AuthStore,
  signal: AbortSignal,
): Promise<Result<void>> => {
  const started = await beginChannelRevocation(store.withWriteLock, signal)
  if (!started.ok) {
    return started
  }

  while (!signal.aborted) {
    let hasMore = false
    const progress = await store.withWriteLock(async (readRecord, writeRecord) => {
      if (signal.aborted) {
        return failure(EN.AUTH_LOGOUT_ABORTED)
      }
      const current = await readAuthStoreState(readRecord)
      if (!current.ok) {
        return current
      }
      const state = current.data
      if (state?.status !== 'revoking') {
        return success(undefined)
      }

      const [token] = state.pendingRefreshTokens
      if (token === undefined) {
        return failure(EN.AUTH_STORE_RECORD_INVALID, { params: { reason: 'invalid-state' } })
      }
      const revoked = await revokeGoogleRefreshToken(token, signal)
      if (!revoked.ok) {
        return revoked
      }

      hasMore = state.pendingRefreshTokens.some((pending) => pending !== token)
      return saveRevocationProgress(writeRecord, state, token)
    })
    if (!progress.ok || !hasMore) {
      return progress
    }
  }
  return failure(EN.AUTH_LOGOUT_ABORTED)
}
