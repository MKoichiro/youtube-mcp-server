import type { AuthStore } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result } from '#src/result/index'

import { buildChannelChoices, type ChannelChoice } from './buildChannelChoices.ts'
import { requireSelectableChannelState } from './requireSelectableChannelState.ts'
import { saveActiveChannel } from './saveActiveChannel.ts'

export interface ChannelSelectionOptions {
  /** 候補を端末に表示し，選ばれた ID を返す．中断時は入力待ちを終了し，3230 を返す． */
  readonly chooseChannel: (
    choices: readonly ChannelChoice[],
    signal: AbortSignal,
  ) => Promise<Result<string>>
  /** 端末での中断を，入力待ちと保存処理の両方に伝える． */
  readonly signal: AbortSignal
}

/**
 * 登録済みのチャンネルを端末に提示し，選んだ ID をこの環境の使用先にする．
 *
 * @param store - 候補の読み出しと，選択後の排他更新に使う保管庫．
 * @param options - 端末での選択処理と中断シグナル．
 * @returns 保存に成功したチャンネル ID，または読み出し・選択・保存の失敗結果．
 * @throws 選択処理が提示していない ID を成功として返した場合．
 */
export const runChannelSelection = async (
  store: AuthStore,
  options: ChannelSelectionOptions,
): Promise<Result<string>> => {
  const { chooseChannel, signal } = options
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }

  const record = await readAuthStoreState(store.readRecord)
  if (!record.ok) {
    return record
  }
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }
  const state = requireSelectableChannelState(record.data)
  if (!state.ok) {
    return state
  }

  const selected = await chooseChannel(buildChannelChoices(state.data), signal)
  if (!selected.ok) {
    return selected
  }
  if (signal.aborted) {
    return failure(EN.AUTH_CHANNEL_SELECTION_ABORTED)
  }
  if (!state.data.channels.some(({ channelId }) => channelId === selected.data)) {
    throw new RangeError('Expected the selected channel ID to be one of the displayed choices.')
  }

  const saved = await saveActiveChannel(store.withWriteLock, selected.data, signal)
  return saved.ok ? selected : saved
}
