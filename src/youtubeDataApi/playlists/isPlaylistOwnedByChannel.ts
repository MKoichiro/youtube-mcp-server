import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { fetchOwnedPlaylistIdsPage } from './fetchOwnedPlaylistIdsPage.ts'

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
  signal.throwIfAborted()
  const seenTokens = new Set<string>()
  let pageToken: string | undefined

  for (;;) {
    const page = await fetchOwnedPlaylistIdsPage(pageToken, youtubeClient, signal)
    signal.throwIfAborted()
    if (!page.ok) {
      return page
    }
    if (page.data.items.some((item) => item.id === playlistId)) {
      return success(true)
    }

    const { nextPageToken } = page.data
    if (nextPageToken == null) {
      return success(false)
    }
    if (seenTokens.has(nextPageToken)) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
    seenTokens.add(nextPageToken)
    pageToken = nextPageToken
  }
}
