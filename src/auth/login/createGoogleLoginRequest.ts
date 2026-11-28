import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library'

import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

export const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly'
const TOKEN_EXCHANGE_TIMEOUT_MS = 10_000

export interface GoogleLoginRequest {
  /** Google consent URL for the user to open in a browser. */
  readonly authorizationUrl: string
  /** Client configured with the same ID and redirect URI for the code exchange. */
  readonly client: OAuth2Client
  /** PKCE verifier held in process memory until the code exchange. */
  readonly codeVerifier: string
  /** Login cancellation signal, or `undefined` when omitted. */
  readonly signal: AbortSignal | undefined
}

/**
 * Generate a PKCE verifier for one login and build a consent URL requesting YouTube read access.
 *
 * @param config - OAuth credentials selected for this login.
 * @param redirectUri - Redirect URI provided by the running loopback listener.
 * @param state - Random value for matching this login to its callback.
 * @param signal - Optional signal that cancels the token exchange. Without it only the exchange timeout applies.
 * @returns The consent URL, client and verifier, or a login request preparation failure.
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
      // Keep the SDK's default diagnostics from logging token responses.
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
