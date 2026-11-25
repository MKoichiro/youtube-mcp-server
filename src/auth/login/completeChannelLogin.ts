import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'

import type { GoogleLoginRequest } from './createGoogleLoginRequest.ts'
import { exchangeGoogleLoginCode } from './exchangeGoogleLoginCode.ts'
import { fetchLoginChannel } from './fetchLoginChannel.ts'
import type { LoginChannel } from './parseLoginChannel.ts'
import { resolveLoginRefreshToken } from './resolveLoginRefreshToken.ts'
import { saveLoginChannel } from './saveLoginChannel.ts'

/** 同意開始時に保持した値と，同じログインのコールバックから受け取った認証コード． */
export interface CompleteChannelLoginInput {
  /** ブラウザーで同意を求める前に読み出した保管状態．記録がなければ `null`． */
  readonly initialState: AuthStoreState | null
  /** 同意 URL の生成に使った OAuth クライアント設定． */
  readonly clientConfig: OAuthClientConfig
  /** 同意 URL の生成に使ったクライアントと PKCE 検証値を持つログイン要求． */
  readonly request: GoogleLoginRequest
  /** ループバックの待受で state を照合済みの認証コード． */
  readonly code: string
}

/**
 * 認証コードを交換し，今回の認可に対応する YouTube チャンネルを照合して保管庫に登録する．
 *
 * @param withWriteLock - 保存時に登録を読み直して書き込むための，保管庫の排他更新処理．
 * @param input - 同意開始時の保管状態・クライアント設定・ログイン要求と，待受が返した認証コード．
 * @param signal - 同意 URL の生成時に createGoogleLoginRequest に渡した操作中断シグナル．
 * @returns 保存に成功したチャンネルの ID と今回取得した表示名，または処理を中止した段階の AppError．
 * 名前だけを取得できなかった場合，成功結果の表示名は `null`．
 */
export const completeChannelLogin = async (
  withWriteLock: WithAuthStoreWriteLock,
  input: CompleteChannelLoginInput,
  signal: AbortSignal,
): Promise<Result<LoginChannel>> => {
  const { initialState, clientConfig, request, code } = input
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  if (initialState?.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }

  const tokens = await exchangeGoogleLoginCode(request, code)
  if (!tokens.ok) {
    return tokens
  }

  const channel = await fetchLoginChannel(tokens.data.accessToken, signal)
  if (!channel.ok) {
    return channel
  }

  const refreshToken = await resolveLoginRefreshToken(
    initialState,
    channel.data.channelId,
    tokens.data.refreshToken,
    signal,
  )
  if (!refreshToken.ok) {
    return refreshToken
  }

  const saved = await saveLoginChannel(
    withWriteLock,
    { initialState, clientConfig, channel: channel.data, refreshToken: refreshToken.data },
    signal,
  )
  return saved.ok ? channel : saved
}
