import { gaxios } from 'google-auth-library'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'

import { type GoogleLoginRequest, YOUTUBE_READONLY_SCOPE } from './createGoogleLoginRequest.ts'
import { type GoogleLoginTokens, parseGoogleLoginTokens } from './parseGoogleLoginTokens.ts'

/**
 * 同意 URL を生成したクライアントと PKCE 検証値で認証コードを交換し，チャンネル照合に使うトークンを返す．
 *
 * @param request - 今回の同意 URL を生成したときのログイン要求．
 * @param code - コールバックで state を照合して受け取った認証コード．
 * @returns 検証済みのトークン．操作中断，通信期限，交換失敗を区別し，応答の検証失敗はそのまま返す．
 */
export const exchangeGoogleLoginCode = async (
  request: GoogleLoginRequest,
  code: string,
): Promise<Result<GoogleLoginTokens>> => {
  try {
    request.signal?.throwIfAborted()
    const { tokens } = await request.client.getToken({ code, codeVerifier: request.codeVerifier })
    request.signal?.throwIfAborted()
    return parseGoogleLoginTokens(tokens, YOUTUBE_READONLY_SCOPE)
  } catch (cause) {
    if (request.signal?.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    if (
      cause instanceof gaxios.GaxiosError &&
      cause.config.signal?.aborted &&
      cause.code === 'TimeoutError'
    ) {
      return failure(EN.AUTH_TOKEN_TIMEOUT)
    }
    return failure(EN.AUTH_TOKEN_EXCHANGE_FAILED)
  }
}
