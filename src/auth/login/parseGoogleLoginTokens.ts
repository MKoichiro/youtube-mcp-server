import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * Validates a nonempty OAuth token without whitespace.
 *
 * @example
 * ```json
 * "example-token"
 * ```
 */
const tokenValueSchema = z.string().regex(/^\S+$/u)

/**
 * Validates the bearer token response before checking the requested scope.
 *
 * @example
 * ```json
 * {
 *   "token_type": "Bearer",
 *   "access_token": "example-access",
 *   "refresh_token": "example-refresh"
 * }
 * ```
 */
const tokenResponseSchema = z.object({
  token_type: z.string().refine((value) => value.toLowerCase() === 'bearer'),
  access_token: tokenValueSchema,
  refresh_token: tokenValueSchema.nullish(),
  scope: z.string().min(1).optional(),
})

/** Access token used to identify the channel and any refresh token issued in the same response. */
export interface GoogleLoginTokens {
  readonly accessToken: string
  /** New refresh token, or `null` if the response omitted it. */
  readonly refreshToken: string | null
}

/**
 * Validate tokens returned by a code exchange or access token refresh.
 * If the response omits the scope during refresh, the refresh operation verifies it with Google separately.
 *
 * @param value - SDK tokens returned by the exchange or copied from the refresh event.
 * @param requestedScope - YouTube read scope requested at consent.
 * @returns The validated tokens, or a failure for an invalid response or a missing grant.
 */
export const parseGoogleLoginTokens = (
  value: unknown,
  requestedScope: string,
): Result<GoogleLoginTokens> => {
  const parsed = tokenResponseSchema.safeParse(value)
  if (!parsed.success) {
    return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
  }

  const { access_token, refresh_token, scope } = parsed.data
  if (scope !== undefined && !scope.split(' ').includes(requestedScope)) {
    return failure(EN.AUTH_SCOPE_NOT_GRANTED)
  }

  return success({ accessToken: access_token, refreshToken: refresh_token ?? null })
}
