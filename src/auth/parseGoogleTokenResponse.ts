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
 * Validates the bearer token response and its optional scope string.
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

/** Tokens and scope information parsed from a Google token response. */
export interface ParsedGoogleTokenResponse {
  readonly accessToken: string
  /** Newly issued refresh token, or `null` when absent. */
  readonly refreshToken: string | null
  /** Scope names from the response, or `null` when the scope field was omitted. */
  readonly grantedScopes: readonly string[] | null
}

/**
 * Parses a Google token response and preserves whether Google supplied the granted scopes.
 *
 * @param value - SDK token data returned by a code exchange or refresh.
 * @returns The normalized tokens and reported scopes, or error 3226 for an invalid response.
 */
export const parseGoogleTokenResponse = (value: unknown): Result<ParsedGoogleTokenResponse> => {
  const parsed = tokenResponseSchema.safeParse(value)
  if (!parsed.success) {
    return failure(EN.AUTH_TOKEN_RESPONSE_INVALID)
  }

  const { access_token, refresh_token, scope } = parsed.data
  return success({
    accessToken: access_token,
    refreshToken: refresh_token ?? null,
    grantedScopes: scope === undefined ? null : scope.split(' ').filter(Boolean),
  })
}
