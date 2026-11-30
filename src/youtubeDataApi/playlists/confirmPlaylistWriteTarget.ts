import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { fetchLikedPlaylistId } from '#src/youtubeDataApi/channels/fetchLikedPlaylistId'

import { fetchOwnedPlaylistIdsPage } from './fetchOwnedPlaylistIdsPage.ts'

/**
 * Confirms that a playlist was created by the selected channel or is its Liked videos playlist.
 *
 * @param playlistId - Normalized ID of the requested destination.
 * @param channel - Channel and OAuth client obtained for write access at the start of the call.
 * @param signal - Cancels the ownership search and the Liked videos lookup.
 * @returns A promise resolving to success with no value for an allowed destination, error 3302
 * for a reserved or unmatched ID, or the failure that prevented the lookup from completing.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const confirmPlaylistWriteTarget = async (
  playlistId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<void>> => {
  signal.throwIfAborted()
  if (playlistId === 'WL' || playlistId === 'HL') {
    return failure(EN.PLAYLIST_TARGET_UNAVAILABLE)
  }

  const seenTokens = new Set<string>()
  let pageToken: string | undefined
  for (;;) {
    const page = await fetchOwnedPlaylistIdsPage(pageToken, channel.youtubeClient, signal)
    signal.throwIfAborted()
    if (!page.ok) {
      return page
    }
    if (page.data.items.some((item) => item.id === playlistId)) {
      return success(undefined)
    }

    const { nextPageToken } = page.data
    if (nextPageToken == null) {
      break
    }
    if (seenTokens.has(nextPageToken)) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
    seenTokens.add(nextPageToken)
    pageToken = nextPageToken
  }

  const liked = await fetchLikedPlaylistId(channel.channelId, channel.youtubeClient, signal)
  signal.throwIfAborted()
  if (!liked.ok) {
    return liked.error.name === EN.LIKED_PLAYLIST_ID_UNAVAILABLE
      ? failure(EN.PLAYLIST_TARGET_UNAVAILABLE)
      : liked
  }
  return liked.data === playlistId ? success(undefined) : failure(EN.PLAYLIST_TARGET_UNAVAILABLE)
}
