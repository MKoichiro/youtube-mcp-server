import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Require at least one registered channel before selection.
 *
 * @param state - Validated store state, or `null` if no record exists.
 * @returns Ready state with channels, error 3209 during revocation, or error 3201 with the applicable login command.
 */
export const requireSelectableChannelState = (
  state: AuthStoreState | null,
): Result<Extract<AuthStoreState, { status: 'ready' }>> => {
  if (state?.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }
  if (state === null || state.channels.length === 0) {
    return failure(EN.AUTH_CONNECTION_REQUIRED, {
      params: { loginCommand: state === null ? 'auth login --client-file <path>' : 'auth login' },
    })
  }
  return success(state)
}
