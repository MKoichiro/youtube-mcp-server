import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Disable all registered channels and record the refresh tokens to revoke at Google.
 *
 * @param withWriteLock - Serializes the update to this environment's store.
 * @param signal - Optional terminal cancellation checked before writing. Omit to proceed without cancellation.
 * @returns Success without a value after saving or if empty or already revoking, or a cancellation or store failure.
 */
export const beginChannelRevocation = async (
  withWriteLock: WithAuthStoreWriteLock,
  signal?: AbortSignal,
): Promise<Result<void>> => {
  if (signal?.aborted) {
    return failure(EN.AUTH_LOGOUT_ABORTED)
  }

  return updateAuthStoreState(withWriteLock, (current) => {
    if (signal?.aborted) {
      return failure(EN.AUTH_LOGOUT_ABORTED)
    }
    if (current === null || current.status === 'revoking' || current.channels.length === 0) {
      return success('unchanged')
    }

    const tokens = current.channels.map(({ refreshToken }) => refreshToken)
    return success({
      version: current.version,
      status: 'revoking',
      clientConfig: current.clientConfig,
      activeChannelId: null,
      pendingRefreshTokens: [...new Set(tokens)],
    })
  })
}
