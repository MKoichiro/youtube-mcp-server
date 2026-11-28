import { gaxios } from 'google-auth-library'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'

import { type GoogleLoginRequest, YOUTUBE_READONLY_SCOPE } from './createGoogleLoginRequest.ts'
import { type GoogleLoginTokens, parseGoogleLoginTokens } from './parseGoogleLoginTokens.ts'

/**
 * Exchange the callback code with the client and PKCE verifier used to generate the consent URL.
 *
 * @param request - Retained client, verifier and optional signal for this login.
 * @param code - Authorization code from the callback with verified state.
 * @returns Validated tokens, or a cancellation, timeout, exchange or response validation failure.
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
