import { gaxios } from 'google-auth-library'

import type { GoogleTokensWithAccess } from '#src/auth/googleTokensWithAccess'
import { parseGoogleTokenResponse } from '#src/auth/parseGoogleTokenResponse'
import { resolveGoogleTokenAccess } from '#src/auth/resolveGoogleTokenAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import type { GoogleLoginRequest } from './createGoogleLoginRequest.ts'

/**
 * Exchanges the callback code and resolves the YouTube access granted to the returned access token.
 *
 * @param request - Retained client, verifier and optional signal for this login.
 * @param code - Authorization code from the callback with verified state.
 * @returns The tokens and verified access, or a failure for cancellation, timeout, an invalid
 * response, insufficient scopes, or a failed exchange or scope lookup.
 */
export const exchangeGoogleLoginCode = async (
  request: GoogleLoginRequest,
  code: string,
): Promise<Result<GoogleTokensWithAccess>> => {
  try {
    request.signal?.throwIfAborted()
    const { tokens } = await request.client.getToken({ code, codeVerifier: request.codeVerifier })
    request.signal?.throwIfAborted()
    const parsed = parseGoogleTokenResponse(tokens)
    if (!parsed.ok) {
      return parsed
    }

    const access = await resolveGoogleTokenAccess(parsed.data, request.client, request.signal)
    request.signal?.throwIfAborted()
    if (!access.ok) {
      return access
    }

    const { accessToken, refreshToken } = parsed.data
    return success({ accessToken, refreshToken, access: access.data })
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
