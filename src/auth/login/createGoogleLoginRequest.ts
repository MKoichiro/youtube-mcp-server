import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library'

import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

export const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'
const TOKEN_EXCHANGE_TIMEOUT_MS = 10_000

export interface GoogleLoginRequest {
  /** 利用者が端末からブラウザーで開く Google の同意 URL． */
  readonly authorizationUrl: string
  /** 同じクライアント ID と戻り先で認証コードを交換するためのクライアント． */
  readonly client: OAuth2Client
  /** 認証コードの交換に使う PKCE の検証値．端末のメモリに保持する． */
  readonly codeVerifier: string
  /** ログイン操作を中断するシグナル．指定を省略した場合は undefined． */
  readonly signal: AbortSignal | undefined
}

/**
 * 1 回のログインに使う PKCE の検証値を生成し，YouTube の読み取り権限を求める同意 URL を作る．
 *
 * @param config - 初回連携または追加・再連携で選んだ OAuth クライアント設定．
 * @param redirectUri - 待受を開始した LoginCallbackListener が返した戻り先．
 * @param state - 今回のログイン用に生成し，同意 URL にも含める照合値．
 * @param signal - 端末での操作中断を，認証コードの交換にも伝えるシグナル．
 * @returns 同意 URL と，後で認証コードの交換に使うクライアントと検証値．準備に失敗したら AUTH_LOGIN_REQUEST_FAILED を返す．
 */
export const createGoogleLoginRequest = async (
  config: OAuthClientConfig,
  redirectUri: string,
  state: string,
  signal?: AbortSignal,
): Promise<Result<GoogleLoginRequest>> => {
  if (state === '') {
    return failure(EN.AUTH_LOGIN_REQUEST_FAILED)
  }

  try {
    const client = new OAuth2Client({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      redirectUri,
      // SDK の既定の診断処理がトークン応答をログへ渡すのを防ぐ．
      useAuthRequestParameters: false,
      transporterOptions: {
        signal: signal ?? null,
        timeout: TOKEN_EXCHANGE_TIMEOUT_MS,
        retryConfig: { retry: 0 },
        redirect: 'error',
      },
    })
    const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync()
    if (!codeChallenge) {
      return failure(EN.AUTH_LOGIN_REQUEST_FAILED)
    }

    const authorizationUrl = client.generateAuthUrl({
      scope: YOUTUBE_READONLY_SCOPE,
      access_type: 'offline',
      prompt: 'select_account consent',
      state,
      code_challenge_method: CodeChallengeMethod.S256,
      code_challenge: codeChallenge,
    })
    return success({ authorizationUrl, client, codeVerifier, signal })
  } catch {
    return failure(EN.AUTH_LOGIN_REQUEST_FAILED)
  }
}
