import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * Match the callback to this login and extract the authorization code.
 *
 * @param params - Query parameters from the loopback callback URL.
 * @param expectedState - Random state sent in the consent request.
 * @returns The code for token exchange, or a state, parameter or consent failure.
 */
export const parseLoginCallback = (
  params: URLSearchParams,
  expectedState: string,
): Result<string> => {
  const states = params.getAll('state')
  if (expectedState === '' || states.length !== 1 || states[0] !== expectedState) {
    return failure(EN.AUTH_CALLBACK_INVALID, { params: { reason: 'state-mismatch' } })
  }

  const codes = params.getAll('code')
  const errors = params.getAll('error')
  const [code] = codes
  if (codes.length === 1 && code?.trim() && errors.length === 0) {
    return success(code)
  }

  const [error] = errors
  if (errors.length === 1 && error?.trim() && codes.length === 0) {
    return failure(error === 'access_denied' ? EN.AUTH_CONSENT_DENIED : EN.AUTH_CONSENT_FAILED)
  }
  return failure(EN.AUTH_CALLBACK_INVALID, { params: { reason: 'invalid-parameters' } })
}
