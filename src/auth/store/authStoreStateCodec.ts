import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { type AuthStoreState, authStoreStateSchema } from './authStoreState.ts'

/**
 * Validate the store record before serialization or after parsing. Error details never include the credentials.
 *
 * @param value - Untrusted authorization state.
 * @returns Validated state or an invalid-record failure with reason `invalid-state`.
 */
const validateAuthStoreState = (value: unknown): Result<AuthStoreState> => {
  const result = authStoreStateSchema.safeParse(value)
  return result.success
    ? success(result.data)
    : failure(EN.AUTH_STORE_RECORD_INVALID, { params: { reason: 'invalid-state' } })
}

/**
 * Encode validated authorization state for the encrypted store.
 *
 * @param state - Client credentials and channel registrations or outstanding revocations.
 * @returns Plaintext JSON containing the credentials, or an `invalid-state` failure.
 */
export const encodeAuthStoreState = (state: AuthStoreState): Result<string> => {
  const result = validateAuthStoreState(state)
  return result.ok ? success(JSON.stringify(result.data)) : result
}

/**
 * Decode the plaintext JSON returned by the encrypted store.
 *
 * @param text - Decrypted authorization record.
 * @returns Validated state, or a failure with reason `invalid-json` for malformed JSON or `invalid-state` for invalid data.
 * @throws Propagates unexpected parser errors other than a SyntaxError.
 */
export const decodeAuthStoreState = (text: string): Result<AuthStoreState> => {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch (cause) {
    if (cause instanceof SyntaxError) {
      return failure(EN.AUTH_STORE_RECORD_INVALID, { params: { reason: 'invalid-json' } })
    }
    throw cause
  }
  return validateAuthStoreState(value)
}
