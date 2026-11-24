import { failure, type Result } from '#lib/result/index'

import type { AuthStoreState } from './authStoreState.ts'
import type { GoogleLoginRequest } from './createGoogleLoginRequest.ts'
import type { OAuthClientConfig } from './desktopClientConfig.ts'
import { exchangeGoogleLoginCode, type GoogleLoginCodeError } from './exchangeGoogleLoginCode.ts'
import { fetchLoginChannel, type FetchLoginChannelError } from './fetchLoginChannel.ts'
import type { LoginChannel } from './parseLoginChannel.ts'
import {
  type LoginRefreshTokenError,
  resolveLoginRefreshToken,
} from './resolveLoginRefreshToken.ts'
import { saveLoginChannel, type SaveLoginChannelError } from './saveLoginChannel.ts'
import type { WithAuthStoreWriteLock } from './updateAuthStoreState.ts'

/** 同意開始時に保持した値と，同じログインのコールバックから受け取った認証コード． */
export interface CompleteChannelLoginInput {
  /** ブラウザーで同意を求める前に読み出した保管状態．記録がなければ `null`． */
  readonly initialState: AuthStoreState | null
  /** 同意 URL の生成に使った OAuth クライアント設定． */
  readonly clientConfig: OAuthClientConfig
  /** 今回の同意 URL を生成したクライアントと PKCE 検証値を持つログイン要求． */
  readonly request: GoogleLoginRequest
  /** ループバックの待受で state を照合済みの認証コード． */
  readonly code: string
}

export type CompleteChannelLoginError =
  GoogleLoginCodeError | FetchLoginChannelError | LoginRefreshTokenError | SaveLoginChannelError

/**
 * 認証コードを交換し，今回の認可に対応する YouTube チャンネルを照合して保管庫に登録する．
 *
 * @param withWriteLock - 保存時に登録を読み直して書き込むための，保管庫の排他更新処理．
 * @param input - 同意開始時の保管状態・クライアント設定・ログイン要求と，待受が返した認証コード．
 * @param signal - 同意 URL の生成時に createGoogleLoginRequest に渡した操作中断シグナル．
 * @returns 保存に成功したチャンネルの ID と今回取得した表示名，または処理を中止した段階の失敗理由．
 * 名前だけを取得できなかった場合，成功結果の表示名は `null`．
 */
export const completeChannelLogin = async (
  withWriteLock: WithAuthStoreWriteLock,
  input: CompleteChannelLoginInput,
  signal: AbortSignal,
): Promise<Result<LoginChannel, CompleteChannelLoginError>> => {
  const { initialState, clientConfig, request, code } = input
  if (signal.aborted) {
    return failure('login-aborted')
  }
  if (initialState?.status === 'revoking') {
    return failure('revocation-in-progress')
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
