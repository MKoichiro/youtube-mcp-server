import type { youtube_v3 } from '@googleapis/youtube'

import { type Result, success } from '#src/result/index'

import { fetchOwnedPlaylistIdsPage } from './fetchOwnedPlaylistIdsPage.ts'
import { findOwnedPlaylist } from './findOwnedPlaylist.ts'

/**
 * Checks whether the selected channel's list of user-created playlists contains the given ID.
 *
 * @param playlistId - Normalized playlist ID to find.
 * @param youtubeClient - OAuth client for the channel selected at the start of the Tool call.
 * @param signal - Cancels the search, including the current page request.
 * @returns A promise resolving to success with true on a match or false at the end of the list.
 * A page request failure is returned unchanged. A repeated page token yields error 3006.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const isPlaylistOwnedByChannel = async (
  playlistId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<boolean>> => {
  const found = await findOwnedPlaylist(
    playlistId,
    (pageToken) => fetchOwnedPlaylistIdsPage(pageToken, youtubeClient, signal),
    signal,
  )
  signal.throwIfAborted()
  return found.ok ? success(found.data !== null) : found
}
