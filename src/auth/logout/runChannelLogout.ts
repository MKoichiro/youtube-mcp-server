import type { AuthStore } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { beginChannelRevocation } from './beginChannelRevocation.ts'
import { revokeGoogleRefreshToken } from './revokeGoogleRefreshToken.ts'
import { saveRevocationProgress } from './saveRevocationProgress.ts'

/**
 * Disable all registered channels and revoke the pending refresh tokens one at a time.
 *
 * @param store - Serializes disabling access and each read, revocation and progress update.
 * @param signal - Cancels logout. A confirmed revocation is saved even if cancellation follows.
 * @returns Success without a value once all tokens are revoked or none exist, or a store, cancellation or revocation failure.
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
