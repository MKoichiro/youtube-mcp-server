import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { PlaylistItemsAuthMethod } from '#src/youtubeDataApi/mapYoutubeApiError'

import {
  fetchPlaylistItemCandidatesPage,
  type PlaylistItemCandidate,
  type PlaylistItemCandidatesPage,
  type PlaylistItemCandidatesPageRequest,
} from './fetchPlaylistItemCandidatesPage.ts'

/**
 * Collects all occurrences of one video in one playlist, starting with its verified first page.
 *
 * @param request - Normalized playlist and video IDs used to fetch firstPage.
 * @param firstPage - First page already fetched for this request with youtubeClient and authMethod.
 * @param youtubeClient - YouTube client used for the first page and every continuation.
 * @param authMethod - Authentication method used by youtubeClient.
 * @param signal - Cancels the search, including the current page request.
 * @returns A promise resolving to success with all occurrences in response order (empty if none),
 * error 3006 for a repeated item ID, position, or page token, or the original page request failure.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchPlaylistItemCandidates = async (
  request: Omit<PlaylistItemCandidatesPageRequest, 'pageToken'>,
  firstPage: PlaylistItemCandidatesPage,
  youtubeClient: youtube_v3.Youtube,
  authMethod: PlaylistItemsAuthMethod,
  signal: AbortSignal,
): Promise<Result<readonly PlaylistItemCandidate[]>> => {
  signal.throwIfAborted()
  const items: PlaylistItemCandidate[] = []
  const seenIds = new Set<string>()
  const seenPositions = new Set<number>()
  const seenTokens = new Set<string>()
  let page = firstPage

  for (;;) {
    for (const item of page.items) {
      if (seenIds.has(item.playlistItemId) || seenPositions.has(item.playlistPosition)) {
        return failure(EN.YOUTUBE_RESPONSE_INVALID)
      }
      seenIds.add(item.playlistItemId)
      seenPositions.add(item.playlistPosition)
      items.push(item)
    }

    const { nextPageToken } = page
    if (nextPageToken === null) {
      return success(items)
    }
    if (seenTokens.has(nextPageToken)) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
    seenTokens.add(nextPageToken)

    const next = await fetchPlaylistItemCandidatesPage(
      { ...request, pageToken: nextPageToken },
      youtubeClient,
      authMethod,
      signal,
    )
    signal.throwIfAborted()
    if (!next.ok) {
      return next
    }
    page = next.data
  }
}
