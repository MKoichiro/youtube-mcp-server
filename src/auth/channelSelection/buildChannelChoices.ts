import type { AuthStoreState } from '#src/auth/store/authStoreState'

/** 通常状態の保管記録．登録が 0 件の場合も含む． */
type ReadyAuthStoreState = Extract<AuthStoreState, { status: 'ready' }>

/** 端末の `auth use` で利用者に示すチャンネル候補 1 件． */
export interface ChannelChoice {
  readonly channelId: string
  /** 登録時に表示名を取得できなかった場合は `null`． */
  readonly displayName: string | null
  /** このチャンネルが現在の使用先なら `true`． */
  readonly isActive: boolean
}

/**
 * 保管庫の登録から，端末の選択に必要な項目を登録順に取り出す．
 *
 * @param state - 保管庫から読み出し，通常状態であることを確認した連携記録．
 * @returns 登録ごとのチャンネル ID，表示名，使用中の印．登録が 0 件なら空配列．
 */
export const buildChannelChoices = (state: ReadyAuthStoreState): readonly ChannelChoice[] =>
  state.channels.map(({ channelId, displayName }) => ({
    channelId,
    displayName,
    isActive: channelId === state.activeChannelId,
  }))
