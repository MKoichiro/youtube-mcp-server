import { isDeepStrictEqual } from 'node:util'

import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { encodeAuthStoreState } from '#src/auth/store/authStoreStateCodec'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { refreshGoogleAccessToken } from '#src/auth/tokenRefresh/refreshGoogleAccessToken'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { fetchLoginChannel } from './fetchLoginChannel.ts'
import type { SaveLoginChannelInput } from './saveLoginChannel.ts'

/** Store state and refresh token for the final registration check. */
export type ResolvedLoginRefreshToken = Pick<SaveLoginChannelInput, 'initialState' | 'refreshToken'>

/**
 * Resolve the login refresh token. When reusing a stored grant, verify its channel and preserve
 * any replacement before checking write access.
 *
 * @param withWriteLock - Serializes reuse of a stored token with other authorization changes.
 * @param initialState - State at login start, or `null` for the first login.
 * @param channelId - Channel identified with the access token from the code exchange.
 * @param issuedRefreshToken - Refresh token returned by the exchange, or `null` if absent.
 * @param signal - Cancels login after any in-flight rotation has been verified and saved.
 * @returns The token and store state expected at final registration, or the failure that ended login.
 */
export const resolveLoginRefreshToken = async (
  withWriteLock: WithAuthStoreWriteLock,
  initialState: AuthStoreState | null,
  channelId: string,
  issuedRefreshToken: string | null,
  signal: AbortSignal,
): Promise<Result<ResolvedLoginRefreshToken>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  if (initialState?.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }
  if (issuedRefreshToken !== null) {
    return success({ initialState, refreshToken: { source: 'issued', value: issuedRefreshToken } })
  }

  const previous = initialState?.channels.find((entry) => entry.channelId === channelId)
  if (!initialState || !previous) {
    return failure(EN.AUTH_REFRESH_TOKEN_REQUIRED)
  }

  return withWriteLock<ResolvedLoginRefreshToken>(async (readRecord, writeRecord) => {
    if (signal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    const record = await readAuthStoreState(readRecord)
    if (signal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    if (!record.ok) {
      return record
    }
    const state = record.data
    if (state?.status === 'revoking') {
      return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
    }
    if (
      !state ||
      !isDeepStrictEqual(state.clientConfig, initialState.clientConfig) ||
      !isDeepStrictEqual(state.channels, initialState.channels)
    ) {
      return failure(EN.AUTH_REGISTRATION_CHANGED)
    }

    // Once sent, a refresh may invalidate the old token even if login is canceled.
    const rotationSignal = new AbortController().signal
    const tokens = await refreshGoogleAccessToken(
      state.clientConfig,
      previous.refreshToken,
      rotationSignal,
    )
    if (!tokens.ok) {
      return signal.aborted ? failure(EN.AUTH_LOGIN_ABORTED) : tokens
    }
    const value = tokens.data.refreshToken ?? previous.refreshToken
    const rotated = value !== previous.refreshToken
    const verificationSignal = rotated ? rotationSignal : signal
    if (verificationSignal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    const confirmed = await fetchLoginChannel(tokens.data.accessToken, verificationSignal)
    if (!confirmed.ok) {
      return confirmed
    }
    if (
      confirmed.data.channelId !== channelId ||
      state.channels.some((entry) => entry.channelId !== channelId && entry.refreshToken === value)
    ) {
      return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
    }

    let expectedState = state
    if (rotated) {
      expectedState = {
        ...state,
        channels: state.channels.map((entry) =>
          entry.channelId === channelId ? { ...entry, refreshToken: value } : entry,
        ),
      }
      const encoded = encodeAuthStoreState(expectedState)
      if (!encoded.ok) {
        return encoded
      }
      const saved = await writeRecord(encoded.data)
      if (!saved.ok) {
        return saved
      }
    }
    if (signal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    if (tokens.data.access !== 'readWrite') {
      return failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED)
    }
    return success({
      initialState: expectedState,
      refreshToken: { source: 'verified-existing', value },
    })
  })
}
