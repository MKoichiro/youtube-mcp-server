import { type Credentials, gaxios, OAuth2Client } from 'google-auth-library'
import { z } from 'zod'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { YOUTUBE_READONLY_SCOPE } from './createGoogleLoginRequest.ts'
import { fetchLoginChannel } from './fetchLoginChannel.ts'
import { parseGoogleLoginTokens } from './parseGoogleLoginTokens.ts'
import type { SaveLoginChannelInput } from './saveLoginChannel.ts'

const TOKEN_REFRESH_TIMEOUT_MS = 10_000
const invalidGrantSchema = z.object({ error: z.literal('invalid_grant') })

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
        return failure(EN.AUTH_SCOPE_NOT_GRANTED)
      }
    }

    const confirmed = await fetchLoginChannel(accessToken, signal)
    if (!confirmed.ok) {
      return confirmed
    }
    if (confirmed.data.channelId !== channelId) {
      return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
    }
    return refreshToken === null
      ? success({ source: 'verified-existing', value: previous.refreshToken })
      : success({ source: 'issued', value: refreshToken })
  } catch (cause) {
    if (signal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    if (cause instanceof gaxios.GaxiosError) {
      if (cause.config.signal?.aborted && cause.code === 'TimeoutError') {
        return failure(EN.AUTH_TOKEN_TIMEOUT)
      }
      if (
        refreshResponse === undefined &&
        cause.response?.status === 400 &&
        invalidGrantSchema.safeParse(cause.response.data).success
      ) {
        return failure(EN.AUTH_STORED_TOKEN_REJECTED)
      }
    }
    return failure(EN.AUTH_TOKEN_REFRESH_FAILED)
  }
}
