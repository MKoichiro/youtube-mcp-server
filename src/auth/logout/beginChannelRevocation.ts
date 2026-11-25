import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * この環境の全登録を使用停止にし，Google で取り消す更新トークンを保管庫に記録する．
 *
 * @param withWriteLock - この環境の保管庫が提供する排他更新処理．
 * @param signal - 端末からの中断を，使用停止の保存を始める直前まで確認するシグナル．
 * @returns 使用停止の保存が済めば成功．未登録または解除中なら書き込みを省く．中断は 3232，保管庫の失敗はそのまま返す．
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
