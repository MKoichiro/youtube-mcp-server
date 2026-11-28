import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { refreshGoogleAccessToken } from '#src/auth/tokenRefresh/refreshGoogleAccessToken'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { fetchLoginChannel } from './fetchLoginChannel.ts'
import type { SaveLoginChannelInput } from './saveLoginChannel.ts'

/**
 * Choose the refresh token to store. If Google omitted it, verify the saved token against the same channel ID.
 *
 * @param initialState - State at login start, or `null` for the first login.
 * @param channelId - Channel identified with the access token from the code exchange.
 * @param issuedRefreshToken - Refresh token returned by the exchange, or `null` if absent.
 * @param signal - Cancels the refresh request and channel check.
 * @returns The token and its source, or a cancellation, token, state or channel verification failure.
 */
export const resolveLoginRefreshToken = async (
  initialState: AuthStoreState | null,
  channelId: string,
  issuedRefreshToken: string | null,
  signal: AbortSignal,
): Promise<Result<SaveLoginChannelInput['refreshToken']>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  if (initialState?.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }
  if (issuedRefreshToken !== null) {
    return success({ source: 'issued', value: issuedRefreshToken })
  }

  const previous = initialState?.channels.find((entry) => entry.channelId === channelId)
  if (!initialState || !previous) {
    return failure(EN.AUTH_REFRESH_TOKEN_REQUIRED)
  }

  try {
    const tokens = await refreshGoogleAccessToken(
      initialState.clientConfig,
      previous.refreshToken,
      signal,
    )
    signal.throwIfAborted()
    if (!tokens.ok) {
      return tokens
    }

    const { accessToken, refreshToken } = tokens.data
    const confirmed = await fetchLoginChannel(accessToken, signal)
    signal.throwIfAborted()
    if (!confirmed.ok) {
      return confirmed
    }
    if (confirmed.data.channelId !== channelId) {
      return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
    }
    return refreshToken === null
      ? success({ source: 'verified-existing', value: previous.refreshToken })
      : success({ source: 'issued', value: refreshToken })
  } catch {
    return failure(signal.aborted ? EN.AUTH_LOGIN_ABORTED : EN.AUTH_TOKEN_REFRESH_FAILED)
  }
}
