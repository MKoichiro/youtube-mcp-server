import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { requireSelectableChannelState } from './requireSelectableChannelState.ts'

/**
 * 端末で選ばれたチャンネルが今も登録されていることを確かめ，使用先を切り替える．
 *
 * @param withWriteLock - この環境の保管庫が提供する排他更新処理．
 * @param channelId - 利用者が表示済みの候補から選んだチャンネル ID．
 * @param signal - 端末での選択操作の中断を，保存内容を決める直前まで確認するシグナル．
 * @returns 切り替え済み，または既に使用中なら成功．保存条件を満たさない場合と保管庫の失敗は AppError を返す．
 */
export const saveActiveChannel = async (
  withWriteLock: WithAuthStoreWriteLock,
  channelId: string,
  signal: AbortSignal,
): Promise<Result<void>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }

  return updateAuthStoreState(withWriteLock, (current) => {
    if (signal.aborted) {
      return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
    }
    const state = requireSelectableChannelState(current)
    if (!state.ok) {
      return state
    }
    if (state.data.activeChannelId === channelId) {
      return success('unchanged')
    }
    if (!state.data.channels.some((channel) => channel.channelId === channelId)) {
      return failure(EN.AUTH_REGISTRATION_CHANGED)
    }

    return success({ ...state.data, activeChannelId: channelId })
  })
}
