import { type Credentials, gaxios, OAuth2Client } from 'google-auth-library'
import { z } from 'zod'

import { failure, type Result, success } from '#lib/result/index'

import type { AuthStoreState } from './authStoreState.ts'
import { YOUTUBE_READONLY_SCOPE } from './createGoogleLoginRequest.ts'
import { fetchLoginChannel, type FetchLoginChannelError } from './fetchLoginChannel.ts'
import { type GoogleLoginTokenError, parseGoogleLoginTokens } from './parseGoogleLoginTokens.ts'
import type { SaveLoginChannelInput } from './saveLoginChannel.ts'

export type LoginRefreshTokenError =
  | GoogleLoginTokenError
  | FetchLoginChannelError
  | 'revocation-in-progress'
  | 'refresh-token-required'
  | 'stored-token-rejected'
  | 'token-refresh-failed'
  | 'channel-token-mismatch'

const TOKEN_REFRESH_TIMEOUT_MS = 10_000
const invalidGrantSchema = z.object({ error: z.literal('invalid_grant') })

/**
 * 今回のチャンネル登録で保存する更新トークンを決める．発行されなかった場合は，同じ ID の登録を Google で再検証する．
 *
 * @param initialState - ログイン開始時の保管状態．初回連携なら `null`．
 * @param channelId - コード交換で得たアクセストークンで照合済みの YouTube チャンネル ID．
 * @param issuedRefreshToken - コード交換で検証した更新トークン．その応答に含まれなければ `null`．
 * @param signal - ログイン操作の中断を更新要求とチャンネル照合に伝えるシグナル．
 * @returns 保存処理へ渡す更新トークンとその取得元，または資格情報を含まない失敗理由．
 */
export const resolveLoginRefreshToken = async (
  initialState: AuthStoreState | null,
  channelId: string,
  issuedRefreshToken: string | null,
  signal: AbortSignal,
): Promise<Result<SaveLoginChannelInput['refreshToken'], LoginRefreshTokenError>> => {
  if (signal.aborted) {
    return failure('login-aborted')
  }
  if (initialState?.status === 'revoking') {
    return failure('revocation-in-progress')
  }
  if (issuedRefreshToken !== null) {
    return success({ source: 'issued', value: issuedRefreshToken })
  }

  const previous = initialState?.channels.find((entry) => entry.channelId === channelId)
  if (!initialState || !previous) {
    return failure('refresh-token-required')
  }

  let refreshResponse: Credentials | undefined
  try {
    const client = new OAuth2Client({
      ...initialState.clientConfig,
      credentials: { refresh_token: previous.refreshToken },
      useAuthRequestParameters: false,
      transporterOptions: {
        signal,
        timeout: TOKEN_REFRESH_TIMEOUT_MS,
        retryConfig: { retry: 0 },
        redirect: 'error',
      },
    })
    // SDK は refreshAccessToken の戻り値に元の更新トークンを設定するので，その前に応答を複製する．
    client.on('tokens', (tokens) => {
      refreshResponse = { ...tokens }
    })
    await client.refreshAccessToken()
    signal.throwIfAborted()
    const tokens = parseGoogleLoginTokens(refreshResponse, YOUTUBE_READONLY_SCOPE)
    if (!tokens.ok) {
      return tokens
    }
    const { accessToken, refreshToken } = tokens.data
    if (refreshResponse?.scope === undefined) {
      const info = await client.getTokenInfo(accessToken)
      signal.throwIfAborted()
      if (!Array.isArray(info.scopes) || !info.scopes.includes(YOUTUBE_READONLY_SCOPE)) {
        return failure('login-scope-not-granted')
      }
    }

    const confirmed = await fetchLoginChannel(accessToken, signal)
    if (!confirmed.ok) {
      return confirmed
    }
    if (confirmed.data.channelId !== channelId) {
      return failure('channel-token-mismatch')
    }
    return refreshToken === null
      ? success({ source: 'verified-existing', value: previous.refreshToken })
      : success({ source: 'issued', value: refreshToken })
  } catch (cause) {
    if (signal.aborted) {
      return failure('login-aborted')
    }
    if (cause instanceof gaxios.GaxiosError) {
      if (cause.config.signal?.aborted && cause.code === 'TimeoutError') {
        return failure('login-timeout')
      }
      if (
        refreshResponse === undefined &&
        cause.response?.status === 400 &&
        invalidGrantSchema.safeParse(cause.response.data).success
      ) {
        return failure('stored-token-rejected')
      }
    }
    return failure('token-refresh-failed')
  }
}
