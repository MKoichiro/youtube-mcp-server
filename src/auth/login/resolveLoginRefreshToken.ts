import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { refreshGoogleAccessToken } from '#src/auth/tokenRefresh/refreshGoogleAccessToken'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { fetchLoginChannel } from './fetchLoginChannel.ts'
import type { SaveLoginChannelInput } from './saveLoginChannel.ts'

/**
 * 今回のチャンネル登録で保存する更新トークンを決める．発行されなかった場合は，同じ ID の登録を Google で再検証する．
 *
 * @param initialState - ログイン開始時の保管状態．初回連携なら `null`．
 * @param channelId - コード交換で得たアクセストークンで照合済みの YouTube チャンネル ID．
 * @param issuedRefreshToken - コード交換で検証した更新トークン．その応答に含まれなければ `null`．
 * @param signal - ログイン操作の中断を更新要求とチャンネル照合に伝えるシグナル．
 * @returns 保存処理へ渡す更新トークンとその取得元．トークン応答の検証またはチャンネルの再照合に失敗した場合は，その失敗結果を返す．
 */
export const resolveLoginRefreshToken = async (
  initialState: AuthStoreState | null,
  channelId: string,
  issuedRefreshToken: string | null,
  signal: AbortSignal,
): Promise<Result<SaveLoginChannelInput['refreshToken']>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  if (initialState?.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }
  if (issuedRefreshToken !== null) {
    return success({ source: 'issued', value: issuedRefreshToken })
  }

  const previous = initialState?.channels.find((entry) => entry.channelId === channelId)
  if (!initialState || !previous) {
    return failure(EN.AUTH_REFRESH_TOKEN_REQUIRED)
  }

  try {
    const tokens = await refreshGoogleAccessToken(
      initialState.clientConfig,
      previous.refreshToken,
      signal,
    )
    signal.throwIfAborted()
    if (!tokens.ok) {
      return tokens
    }

    const { accessToken, refreshToken } = tokens.data
    const confirmed = await fetchLoginChannel(accessToken, signal)
    signal.throwIfAborted()
    if (!confirmed.ok) {
      return confirmed
    }
    if (confirmed.data.channelId !== channelId) {
      return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
    }
    return refreshToken === null
      ? success({ source: 'verified-existing', value: previous.refreshToken })
      : success({ source: 'issued', value: refreshToken })
  } catch {
    return failure(signal.aborted ? EN.AUTH_LOGIN_ABORTED : EN.AUTH_TOKEN_REFRESH_FAILED)
  }
}
