import { type Credentials, gaxios, OAuth2Client } from 'google-auth-library'
import { z } from 'zod'

import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import type { GoogleTokensWithAccess } from '#src/auth/googleTokensWithAccess'
import { parseGoogleTokenResponse } from '#src/auth/parseGoogleTokenResponse'
import { resolveGoogleTokenAccess } from '#src/auth/resolveGoogleTokenAccess'
import { resolveYoutubeAccess } from '#src/auth/youtubeAccess'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

const TOKEN_REFRESH_TIMEOUT_MS = 10_000
/**
 * Identifies Google's refresh error for a rejected grant.
 *
 * @example
 * ```json
 * {
 *   "error": "invalid_grant"
 * }
 * ```
 */
const invalidGrantSchema = z.object({ error: z.literal('invalid_grant') })

/** Refreshed tokens, verified YouTube access and the access token's expiration time. */
export interface RefreshedGoogleTokens extends GoogleTokensWithAccess {
  /** Expiration in Unix milliseconds, or `null` when omitted. Tokens without an expiration are never cached. */
  readonly expiresAt: number | null
}

/**
 * Refresh the access token and verify its granted YouTube access.
 *
 * @param clientConfig - Credentials of the OAuth application that issued the refresh token.
 * @param refreshToken - Saved refresh token for the channel.
 * @param signal - Cancels refresh and scope lookup.
 * @param saveRotatedToken - Optional writer for a replacement token. When provided, cancellation waits for the refresh
 * and required write. When omitted, the signal also applies to the refresh request itself.
 * @returns Refreshed tokens, verified access and expiration, or a refresh, grant or store failure.
 * @throws The signal's abort reason when canceled.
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
        // Finish the refresh before observing cancellation if Google's replacement may invalidate the stored token.
        signal: saveRotatedToken ? null : signal,
        timeout: TOKEN_REFRESH_TIMEOUT_MS,
        retryConfig: { retry: 0 },
        redirect: 'error',
      },
    })
    // Copy Google's replacement before the SDK overwrites refresh_token with the old value.
    client.on('tokens', (tokens) => {
      refreshResponse = { ...tokens }
    })
    await client.refreshAccessToken()
    refreshCompleted = true
    const tokens = parseGoogleTokenResponse(refreshResponse)
    if (!tokens.ok) {
      signal.throwIfAborted()
      return tokens
    }

    const { accessToken, grantedScopes, refreshToken: replacement } = tokens.data
    const reportedAccess = grantedScopes === null ? null : resolveYoutubeAccess(grantedScopes)
    if (reportedAccess && !reportedAccess.ok) {
      signal.throwIfAborted()
      return reportedAccess
    }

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
    // After any required write, the optional scope lookup can use the caller's signal.
    client.transporter.defaults.signal = signal
    const access = reportedAccess ?? (await resolveGoogleTokenAccess(tokens.data, client, signal))
    signal.throwIfAborted()
    if (!access.ok) {
      return access
    }

    const expiresAt = refreshResponse?.expiry_date ?? null
    // The SDK converts valid expires_in to expiry_date. A leftover value such as zero is invalid.
    if (
      (refreshResponse && Object.hasOwn(refreshResponse, 'expires_in')) ||
      (expiresAt !== null && (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()))
    ) {
      return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
    }
    return success({ accessToken, refreshToken: replacement, access: access.data, expiresAt })
  } catch (cause) {
    signal.throwIfAborted()
    if (!refreshCompleted && refreshResponse !== undefined) {
      // The response event fired, but the SDK could not finish processing the invalid token response.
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
