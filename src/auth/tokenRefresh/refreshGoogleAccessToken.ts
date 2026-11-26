import { type Credentials, gaxios, OAuth2Client } from 'google-auth-library'
import { z } from 'zod'

import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import { YOUTUBE_READONLY_SCOPE } from '#src/auth/login/createGoogleLoginRequest'
import {
  type GoogleLoginTokens,
  parseGoogleLoginTokens,
} from '#src/auth/login/parseGoogleLoginTokens'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

const TOKEN_REFRESH_TIMEOUT_MS = 10_000
const invalidGrantSchema = z.object({ error: z.literal('invalid_grant') })

/** Google の更新応答から取得したトークンと，アクセストークンの有効期限． */
export interface RefreshedGoogleTokens extends GoogleLoginTokens {
  /** Unix 時刻のミリ秒．期限が省略された場合は `null` で，次の要求には再利用しない． */
  readonly expiresAt: number | null
}

/**
 * 保存済みの更新トークンでアクセストークンを取得し，YouTube の読み取り権限を確認する．
 *
 * @param clientConfig - 更新トークンを発行した OAuth アプリの設定．
 * @param refreshToken - 対象チャンネルの保存済み更新トークン．
 * @param signal - トークンの更新と権限照会に伝える中止シグナル．
 * @param saveRotatedToken - 新しい更新トークンを保存する操作．指定時は更新要求からその保存まで要求者の中止を保留する．
 * @returns アクセストークン，有効期限，今回発行された更新トークン（省略時は `null`），または失敗結果．
 * @throws 呼び出し元が中止した場合は，そのシグナルの中止理由．
 */
export const refreshGoogleAccessToken = async (
  clientConfig: OAuthClientConfig,
  refreshToken: string,
  signal: AbortSignal,
  saveRotatedToken?: (replacement: string) => Promise<Result<void>>,
): Promise<Result<RefreshedGoogleTokens>> => {
  signal.throwIfAborted()
  let refreshResponse: Credentials | undefined
  let refreshCompleted = false
  try {
    const client = new OAuth2Client({
      ...clientConfig,
      credentials: { refresh_token: refreshToken },
      useAuthRequestParameters: false,
      transporterOptions: {
        // Google が元の更新トークンを無効にした場合に備え，保存を伴う更新要求は通信期限まで待つ．
        signal: saveRotatedToken ? null : signal,
        timeout: TOKEN_REFRESH_TIMEOUT_MS,
        retryConfig: { retry: 0 },
        redirect: 'error',
      },
    })
    // SDK が refresh_token を元の値で上書きする前に，Google が発行した値を取得する．
    client.on('tokens', (tokens) => {
      refreshResponse = { ...tokens }
    })
    await client.refreshAccessToken()
    refreshCompleted = true
    const tokens = parseGoogleLoginTokens(refreshResponse, YOUTUBE_READONLY_SCOPE)
    if (!tokens.ok) {
      signal.throwIfAborted()
      return tokens
    }

    const replacement = tokens.data.refreshToken
    if (saveRotatedToken && replacement !== null && replacement !== refreshToken) {
      try {
        const saved = await saveRotatedToken(replacement)
        if (!saved.ok) {
          return saved
        }
      } catch {
        return failure(EN.AUTH_STORE_UNAVAILABLE)
      }
    }

    signal.throwIfAborted()
    if (refreshResponse?.scope === undefined) {
      // 更新トークンの保存が済んだ後の権限照会には，要求者の中止を伝える．
      client.transporter.defaults.signal = signal
      const info = await client.getTokenInfo(tokens.data.accessToken)
      signal.throwIfAborted()
      if (!Array.isArray(info.scopes) || !info.scopes.includes(YOUTUBE_READONLY_SCOPE)) {
        return failure(EN.AUTH_SCOPE_NOT_GRANTED)
      }
    }

    const expiresAt = refreshResponse?.expiry_date ?? null
    // SDK は有効な expires_in を expiry_date に変換する．0 などが残った場合も不正な期限とする．
    if (
      (refreshResponse && Object.hasOwn(refreshResponse, 'expires_in')) ||
      (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()))
    ) {
      return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
    }
    return success({ ...tokens.data, expiresAt })
  } catch (cause) {
    signal.throwIfAborted()
    if (!refreshCompleted && refreshResponse !== undefined) {
      // 応答イベントの後で，SDK 自身が不正なトークン応答を処理できなかった場合．
      return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
    }
    if (cause instanceof gaxios.GaxiosError) {
      if (cause.config.signal?.aborted && cause.code === 'TimeoutError') {
        return failure(EN.AUTH_TOKEN_TIMEOUT)
      }
      if (
        !refreshCompleted &&
        cause.response?.status === 400 &&
        invalidGrantSchema.safeParse(cause.response.data).success
      ) {
        return failure(EN.AUTH_STORED_TOKEN_REJECTED)
      }
    }
    return failure(EN.AUTH_TOKEN_REFRESH_FAILED)
  }
}
