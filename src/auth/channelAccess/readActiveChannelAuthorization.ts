import { requireSelectableChannelState } from '#src/auth/channelSelection/requireSelectableChannelState'
import type { OAuthClientConfig } from '#src/auth/clientConfig/desktopClientConfig'
import type { ReadAuthStoreRecord } from '#src/auth/store/authStore'
import { readAuthStoreState } from '#src/auth/store/readAuthStoreState'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/** Stored credentials for reading playlists from the selected channel. */
export interface ActiveChannelAuthorization {
  readonly channelId: string
  readonly clientConfig: OAuthClientConfig
  readonly refreshToken: string
}

/**
 * Read the authorization for the channel currently selected in the store.
 *
 * @param readRecord - Reads the encrypted store for this environment.
 * @returns The selected channel ID, client configuration and refresh token, or a store or selection failure.
 */
export const readActiveChannelAuthorization = async (
  readRecord: ReadAuthStoreRecord,
): Promise<Result<ActiveChannelAuthorization>> => {
  const record = await readAuthStoreState(readRecord)
  if (!record.ok) {
    return record
  }

  const state = requireSelectableChannelState(record.data)
  if (!state.ok) {
    return state
  }

  const { activeChannelId, channels, clientConfig } = state.data
  const channel = channels.find(({ channelId }) => channelId === activeChannelId)
  if (!channel) {
    return failure(EN.AUTH_STORE_RECORD_INVALID, { params: { reason: 'invalid-state' } })
  }

  return success({ channelId: channel.channelId, clientConfig, refreshToken: channel.refreshToken })
}
