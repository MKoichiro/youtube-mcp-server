import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure } from '#src/result/index'

import type { GoogleLoginRequest } from './createGoogleLoginRequest.ts'
import { exchangeGoogleLoginCode } from './exchangeGoogleLoginCode.ts'
import { fetchLoginChannel } from './fetchLoginChannel.ts'
import type { LoginChannel } from './parseLoginChannel.ts'
import { resolveLoginRefreshToken } from './resolveLoginRefreshToken.ts'
import { saveLoginChannel } from './saveLoginChannel.ts'

/** Values retained from the start of consent and the code returned for the same login. */
export interface CompleteChannelLoginInput {
  /** Store state before opening the consent page, or `null` for the first login. */
  readonly initialState: AuthStoreState | null
  /** Client credentials used to generate the consent URL. */
  readonly clientConfig: OAuthClientConfig
  /** Client and PKCE verifier used to generate the consent URL. */
  readonly request: GoogleLoginRequest
  /** Authorization code whose state the loopback listener has verified. */
  readonly code: string
}

/**
 * Exchange the code, verify write access and the channel covered by the grant, and save its registration.
 *
 * @param withWriteLock - Locks the store while checking the registration again and writing it.
 * @param input - Initial state, credentials, login request and callback code for this login.
 * @param signal - Cancellation signal supplied when creating the Google login request.
 * @returns The saved channel ID and display name (or `null` if unavailable), or the failure that ended login.
 */
export const completeChannelLogin = async (
  withWriteLock: WithAuthStoreWriteLock,
  input: CompleteChannelLoginInput,
  signal: AbortSignal,
): Promise<Result<LoginChannel>> => {
  const { initialState, clientConfig, request, code } = input
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }
  if (initialState?.status === 'revoking') {
    return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
  }

  const tokens = await exchangeGoogleLoginCode(request, code)
  if (!tokens.ok) {
    return tokens
  }
  if (tokens.data.access !== 'readWrite') {
    return failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED)
  }

  const channel = await fetchLoginChannel(tokens.data.accessToken, signal)
  if (!channel.ok) {
    return channel
  }

  const resolved = await resolveLoginRefreshToken(
    withWriteLock,
    initialState,
    channel.data.channelId,
    tokens.data.refreshToken,
    signal,
  )
  if (!resolved.ok) {
    return resolved
  }

  const saved = await saveLoginChannel(
    withWriteLock,
    { ...resolved.data, clientConfig, channel: channel.data },
    signal,
  )
  return saved.ok ? channel : saved
}
