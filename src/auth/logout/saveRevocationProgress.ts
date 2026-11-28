import type { WriteAuthStoreRecord } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { encodeAuthStoreState } from '#src/auth/store/authStoreStateCodec'
import type { Result } from '#src/result/index'

/**
 * Remove a refresh token from the pending list after Google confirms revocation.
 *
 * @param writeRecord - Writer bound to the lock under which the record was read.
 * @param state - Latest revoking state from that lock, held until the progress is saved.
 * @param revokedToken - Refresh token confirmed revoked or already invalid.
 * @returns Success after saving the remaining queue or, for the last token, an empty ready state retaining the credentials.
 * Returns a failure if the new state cannot be encoded or written.
 * @throws A RangeError if the token is absent from the pending list.
 */
export const saveRevocationProgress = async (
  writeRecord: WriteAuthStoreRecord,
  state: Extract<AuthStoreState, { status: 'revoking' }>,
  revokedToken: string,
): Promise<Result<void>> => {
  const pendingRefreshTokens = state.pendingRefreshTokens.filter((token) => token !== revokedToken)
  if (pendingRefreshTokens.length === state.pendingRefreshTokens.length) {
    throw new RangeError('Expected the confirmed token to be pending revocation.')
  }

  const next: AuthStoreState =
    pendingRefreshTokens.length > 0
      ? { ...state, pendingRefreshTokens }
      : {
          version: state.version,
          status: 'ready',
          clientConfig: state.clientConfig,
          channels: [],
          activeChannelId: null,
        }

  const encoded = encodeAuthStoreState(next)
  if (!encoded.ok) {
    return encoded
  }
  return writeRecord(encoded.data)
}
