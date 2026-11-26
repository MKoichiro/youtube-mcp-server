import { requireSelectableChannelState } from '#src/auth/channelSelection/requireSelectableChannelState'
import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/** 再生リストの読み取りに使う，選択中のチャンネルの保存済み認可． */
export interface ActiveChannelAuthorization {
  readonly channelId: string
  readonly clientConfig: OAuthClientConfig
  readonly refreshToken: string
}

/**
 * 保管庫を読み直し，現在選択されているチャンネルの認可を取り出す．
 *
 * @param readRecord - この環境の暗号化保管庫から連携記録を読み出す関数．
 * @returns 選択中のチャンネル ID，OAuth クライアント設定，更新トークン．
 * 読み出しに失敗した場合，または使用できる登録がない場合は，対応する失敗結果を返す．
 */
export const readActiveChannelAuthorization = async (
  readRecord: ReadAuthStoreRecord,
): Promise<Result<ActiveChannelAuthorization>> => {
  const record = await readAuthStoreState(readRecord)
  if (!record.ok) {
    return record
  }

  const state = requireSelectableChannelState(record.data)
  if (!state.ok) {
    return state
  }

  const { activeChannelId, channels, clientConfig } = state.data
  const channel = channels.find(({ channelId }) => channelId === activeChannelId)
  if (!channel) {
    return failure(EN.AUTH_STORE_RECORD_INVALID, { params: { reason: 'invalid-state' } })
  }

  return success({ channelId: channel.channelId, clientConfig, refreshToken: channel.refreshToken })
}
