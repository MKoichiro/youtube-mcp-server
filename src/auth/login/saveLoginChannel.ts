import { isDeepStrictEqual } from 'node:util'

import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import type { WithAuthStoreWriteLock } from '#src/auth/store/authStore'
import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { updateAuthStoreState } from '#src/auth/store/updateAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import type { LoginChannel } from './parseLoginChannel.ts'

/** State captured before consent and registration verified with Google. */
export interface SaveLoginChannelInput {
  readonly initialState: AuthStoreState | null
  readonly clientConfig: OAuthClientConfig
  readonly channel: LoginChannel
  /** Newly issued token or stored token verified against the same channel after refresh. */
  readonly refreshToken: { readonly source: 'issued' | 'verified-existing'; readonly value: string }
}

/**
 * Save the verified authorization and automatically select the channel on first registration.
 *
 * @param withWriteLock - Serializes updates to this environment's store.
 * @param input - Initial state, client credentials, verified channel and refresh token.
 * @param signal - Checked inside the lock before deciding what to save.
 * @returns Success without a value when saved or already present, or a cancellation, conflict or store failure.
 */
export const saveLoginChannel = async (
  withWriteLock: WithAuthStoreWriteLock,
  input: SaveLoginChannelInput,
  signal: AbortSignal,
): Promise<Result<void>> => {
  if (signal.aborted) {
    return failure(EN.AUTH_LOGIN_ABORTED)
  }

  return updateAuthStoreState(withWriteLock, (current) => {
    const { initialState, clientConfig, channel, refreshToken } = input
    if (signal.aborted) {
      return failure(EN.AUTH_LOGIN_ABORTED)
    }
    if (current?.status === 'revoking' || initialState?.status === 'revoking') {
      return failure(EN.AUTH_REVOCATION_IN_PROGRESS)
    }
    if (
      !isDeepStrictEqual(initialState?.channels, current?.channels) ||
      !isDeepStrictEqual(initialState?.clientConfig, current?.clientConfig) ||
      (current !== null && !isDeepStrictEqual(current.clientConfig, clientConfig))
    ) {
      return failure(EN.AUTH_REGISTRATION_CHANGED)
    }

    const channels = current?.channels ?? []
    const previous = channels.find(({ channelId }) => channelId === channel.channelId)
    if (
      (refreshToken.source === 'verified-existing' &&
        previous?.refreshToken !== refreshToken.value) ||
      channels.some(
        (entry) =>
          entry.channelId !== channel.channelId && entry.refreshToken === refreshToken.value,
      )
    ) {
      return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
    }

    const registration = {
      channelId: channel.channelId,
      displayName: channel.displayName ?? previous?.displayName ?? null,
      refreshToken: refreshToken.value,
    }
    if (isDeepStrictEqual(previous, registration)) {
      return success('unchanged')
    }
    return success({
      version: 1,
      status: 'ready',
      clientConfig,
      channels: previous
        ? channels.map((entry) => (entry.channelId === channel.channelId ? registration : entry))
        : [...channels, registration],
      activeChannelId: current?.activeChannelId ?? channel.channelId,
    })
  })
}
