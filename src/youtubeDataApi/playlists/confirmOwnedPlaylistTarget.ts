import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { isPlaylistOwnedByChannel } from './isPlaylistOwnedByChannel.ts'

/**
 * Confirms that the selected channel created the playlist to be managed.
 *
 * @param playlistId - Normalized ID of the playlist to check.
 * @param channel - Channel and OAuth client obtained for write access at the start of the call.
 * @param signal - Cancels the ownership search.
 * @returns A promise resolving to success with no value for an owned playlist, error 3305
 * for a reserved ID or an ID absent from the owned list, or the failure from the search.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const confirmOwnedPlaylistTarget = async (
  playlistId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<void>> => {
  signal.throwIfAborted()
  if (playlistId === 'WL' || playlistId === 'HL') {
    return failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
      params: { reason: 'This reserved playlist cannot be managed with this tool' },
    })
  }

  const owned = await isPlaylistOwnedByChannel(playlistId, channel.youtubeClient, signal)
  signal.throwIfAborted()
  if (!owned.ok) {
    return owned
  }
  if (owned.data) {
    return success(undefined)
  }

  return failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
    params: { reason: 'The playlist was not found among those owned by the selected channel' },
  })
}
