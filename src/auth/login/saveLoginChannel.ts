import { isDeepStrictEqual } from 'node:util'

import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import type { LoginChannel } from './parseLoginChannel.ts'

/** ブラウザーでの同意開始時の状態と，Google で照合した登録内容． */
export interface SaveLoginChannelInput {
  readonly initialState: AuthStoreState | null
  readonly clientConfig: OAuthClientConfig
  readonly channel: LoginChannel
  /** 今回発行された値か，更新に使用して同じチャンネル ID を再確認できた保管済みの値． */
  readonly refreshToken: { readonly source: 'issued' | 'verified-existing'; readonly value: string }
}

/**
 * 照合したチャンネルの認可を保管庫に保存し，最初の登録だけを自動で使用中にする．
 *
 * @param withWriteLock - この環境の保管庫が提供する排他更新処理．
 * @param input - ログイン開始時に読んだ状態，使用したクライアント設定，照合済みのチャンネルと更新トークン．
 * @param signal - 待機中の中断を，保存内容を決める時点で確認するためのシグナル．
 * @returns 保存済み，または同じ内容が登録済みなら成功．中断，競合，保管庫の失敗は AppError を返す．
 */
export const saveLoginChannel = async (
  withWriteLock: WithAuthStoreWriteLock,
  input: SaveLoginChannelInput,
  signal: AbortSignal,
): Promise<Result<void>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }

  return updateAuthStoreState(withWriteLock, (current) => {
    const { initialState, clientConfig, channel, refreshToken } = input
    if (signal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    if (current?.status === 'revoking' || initialState?.status === 'revoking') {
      return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
    }
    if (
      !isDeepStrictEqual(initialState?.channels, current?.channels) ||
      !isDeepStrictEqual(initialState?.clientConfig, current?.clientConfig) ||
      (current !== null && !isDeepStrictEqual(current.clientConfig, clientConfig))
    ) {
      return failure(EN.AUTH_REGISTRATION_CHANGED)
    }

    const channels = current?.channels ?? []
    const previous = channels.find(({ channelId }) => channelId === channel.channelId)
    if (
      (refreshToken.source === 'verified-existing' &&
        previous?.refreshToken !== refreshToken.value) ||
      channels.some(
        (entry) =>
          entry.channelId !== channel.channelId && entry.refreshToken === refreshToken.value,
      )
    ) {
      return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
    }

    const registration = {
      channelId: channel.channelId,
      displayName: channel.displayName ?? previous?.displayName ?? null,
      refreshToken: refreshToken.value,
    }
    if (isDeepStrictEqual(previous, registration)) {
      return success('unchanged')
    }
    return success({
      version: 1,
      status: 'ready',
      clientConfig,
      channels: previous
        ? channels.map((entry) => (entry.channelId === channel.channelId ? registration : entry))
        : [...channels, registration],
      activeChannelId: current?.activeChannelId ?? channel.channelId,
    })
  })
}
