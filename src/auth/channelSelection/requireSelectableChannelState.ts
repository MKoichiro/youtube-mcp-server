import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * 保管記録から，使用先を選べる通常状態を取得する．
 *
 * @param state - 読み出し時点の検証済みの記録．記録が未作成なら `null`．
 * @returns 登録が 1 件以上ある通常状態．解除中は 3209，未登録は設定の有無に応じたログイン方法を持つ 3201．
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
