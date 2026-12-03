import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { fetchPlaylistItemMembershipPage } from './fetchPlaylistItemMembershipPage.ts'

const BATCH_SIZE = 50

/**
 * Finds which of the requested playlist item IDs belong to the specified playlist.
 *
 * @param playlistId - Normalized ID of the playlist whose ownership has been confirmed.
 * @param playlistItemIds - Validated item IDs, deduplicated in their original input order.
 * @param youtubeClient - OAuth client used to confirm ownership at the start of the call.
 * @param signal - Cancels the lookup, including the current page request.
 * @returns A promise resolving to the set of matching IDs after every batch has been read.
 * Missing items and items in other playlists are omitted. A repeated item ID or page token
 * within a batch yields error 3006. A page request failure is returned without partial results.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const findPlaylistItemIdsInPlaylist = async (
  playlistId: string,
  playlistItemIds: ReadonlySet<string>,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ReadonlySet<string>>> => {
  signal.throwIfAborted()
  const ids = [...playlistItemIds]
  const matchingIds = new Set<string>()

  for (let offset = 0; offset < ids.length; offset += BATCH_SIZE) {
    const batch = ids.slice(offset, offset + BATCH_SIZE)
    const remainingIds = new Set(batch)
    const seenTokens = new Set<string>()
    let pageToken: string | undefined

    for (;;) {
      const page = await fetchPlaylistItemMembershipPage(batch, pageToken, youtubeClient, signal)
      signal.throwIfAborted()
      if (!page.ok) {
        return page
      }

      for (const { id, snippet } of page.data.items) {
        if (!remainingIds.delete(id)) {
          return failure(EN.YOUTUBE_RESPONSE_INVALID)
        }
        if (snippet.playlistId === playlistId) {
          matchingIds.add(id)
        }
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
  }
  return success(matchingIds)
}
