import { gaxios } from 'google-auth-library'

import { failure, type Result } from '#lib/result/index'

import { type GoogleLoginRequest, YOUTUBE_READONLY_SCOPE } from './createGoogleLoginRequest.ts'
import {
  type GoogleLoginTokenError,
  type GoogleLoginTokens,
  parseGoogleLoginTokens,
} from './parseGoogleLoginTokens.ts'

export type GoogleLoginCodeError =
  GoogleLoginTokenError | 'login-aborted' | 'login-timeout' | 'token-exchange-failed'

/**
 * 同意 URL を生成したクライアントと PKCE 検証値で認証コードを交換し，チャンネル照合に使うトークンを返す．
 *
 * @param request - 今回の同意 URL を生成したときのログイン要求．
 * @param code - コールバックで state を照合して受け取った認証コード．
 * @returns 検証済みのトークン，または資格情報や通信内容を含まない失敗理由．
 */
export const exchangeGoogleLoginCode = async (
  request: GoogleLoginRequest,
  code: string,
): Promise<Result<GoogleLoginTokens, GoogleLoginCodeError>> => {
  try {
    const { tokens } = await request.client.getToken({ code, codeVerifier: request.codeVerifier })
    return parseGoogleLoginTokens(tokens, YOUTUBE_READONLY_SCOPE)
  } catch (cause) {
    if (cause instanceof gaxios.GaxiosError && cause.config.signal?.aborted) {
      return failure(cause.code === 'TimeoutError' ? 'login-timeout' : 'login-aborted')
    }
    return failure('token-exchange-failed')
  }
}
