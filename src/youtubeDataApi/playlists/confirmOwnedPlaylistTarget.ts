import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { fetchOwnedPlaylistIdsPage } from './fetchOwnedPlaylistIdsPage.ts'
import { findOwnedPlaylist } from './findOwnedPlaylist.ts'
import { isPlaylistOwnedByChannel } from './isPlaylistOwnedByChannel.ts'

/**
 * Confirms ownership and reads the total item count from the matching playlist.
 *
 * @param playlistId - Normalized ID of the playlist to check.
 * @param channel - Channel and OAuth client obtained for write access at the start of the call.
 * @param signal - Cancels the ownership search.
 * @param detail - Requests the item count in the same pages used to check ownership.
 * @returns A promise resolving to the item count (including zero), error 3305 for a reserved
 * or unowned playlist, or the failure from the search.
 * @throws Rejects with the signal's reason on cancellation.
 */
export function confirmOwnedPlaylistTarget(
  playlistId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
  detail: 'itemCount',
): Promise<Result<number>>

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
export function confirmOwnedPlaylistTarget(
  playlistId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<void>>

/**
 * Checks the target using the selected channel's list of owned playlists.
 *
 * @param playlistId - Normalized ID of the playlist to check.
 * @param channel - Channel and OAuth client obtained at the start of the write.
 * @param signal - Cancels the ownership search.
 * @param detail - Include item counts when supplied. Omit for an ownership-only check.
 * @returns A promise resolving to the requested ownership result or the failure that prevented it.
 * @throws Rejects with the signal's reason on cancellation.
 */
export async function confirmOwnedPlaylistTarget(
  playlistId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
  detail?: 'itemCount',
): Promise<Result<number | void>> {
  signal.throwIfAborted()
  if (playlistId === 'WL' || playlistId === 'HL') {
    return failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
      params: { reason: 'This reserved playlist cannot be managed with this tool' },
    })
  }

  const owned =
    detail === 'itemCount'
      ? await findOwnedPlaylist(
          playlistId,
          (pageToken) =>
            fetchOwnedPlaylistIdsPage(pageToken, channel.youtubeClient, signal, detail),
          signal,
        )
      : await isPlaylistOwnedByChannel(playlistId, channel.youtubeClient, signal)
  signal.throwIfAborted()
  if (!owned.ok) {
    return owned
  }
  if (owned.data === false || owned.data === null) {
    return failure(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
      params: { reason: 'The playlist was not found among those owned by the selected channel' },
    })
  }

  return success(owned.data === true ? undefined : owned.data.contentDetails.itemCount)
}
