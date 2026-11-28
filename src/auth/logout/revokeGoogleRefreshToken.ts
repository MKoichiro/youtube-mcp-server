import { gaxios } from 'google-auth-library'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

const REVOCATION_TIMEOUT_MS = 10_000
/**
 * Identifies Google's response for a refresh token that is already invalid.
 *
 * @example
 * ```json
 * {
 *   "error": "invalid_token"
 * }
 * ```
 */
const invalidTokenSchema = z.object({ error: z.literal('invalid_token') })

/**
 * Revoke one pending refresh token with Google before recording progress.
 *
 * @param refreshToken - Token from the store's revocation queue.
 * @param signal - Cancels the terminal logout operation.
 * @returns Success without a value if revoked or already invalid, error 3231 if unconfirmed, or error 3232 if canceled.
 */
export const revokeGoogleRefreshToken = async (
  refreshToken: string,
  signal: AbortSignal,
): Promise<Result<void>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGOUT_ABORTED)
  }

  const deadline = AbortSignal.timeout(REVOCATION_TIMEOUT_MS)
  let response: gaxios.GaxiosResponse<unknown>
  try {
    response = await gaxios.request<unknown>({
      url: 'https://oauth2.googleapis.com/revoke',
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      data: new URLSearchParams({ token: refreshToken }),
      signal: AbortSignal.any([signal, deadline]),
      retry: false,
      redirect: 'error',
      responseType: 'json',
      validateStatus: () => true,
    })
  } catch {
    if (signal.aborted) {
      return failure(EN.AUTH_LOGOUT_ABORTED)
    }
    return failure(EN.AUTH_REVOCATION_UNCONFIRMED, {
      params: { reason: deadline.aborted ? 'timeout' : 'request-failed' },
    })
  }

  if (
    response.status === 200 ||
    (response.status === 400 && invalidTokenSchema.safeParse(response.data).success)
  ) {
    return success(undefined)
  }
  return failure(EN.AUTH_REVOCATION_UNCONFIRMED, { params: { reason: 'unexpected-response' } })
}
