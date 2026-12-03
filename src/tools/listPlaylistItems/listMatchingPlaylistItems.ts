import type { youtube_v3 } from '@googleapis/youtube'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { PlaylistItemsAuthMethod } from '#src/youtubeDataApi/mapYoutubeApiError'
import { fetchPlaylistItemCandidates } from '#src/youtubeDataApi/playlists/fetchPlaylistItemCandidates'
import {
  fetchPlaylistItemCandidatesPage,
  type PlaylistItemCandidate,
} from '#src/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage'

import { canRetryPlaylistReadWithOAuth } from './canRetryPlaylistReadWithOAuth.ts'
import type {
  PlaylistMatchInputError,
  ResolvedPlaylistMatchRequest,
} from './resolvePlaylistMatchRequest.ts'

/** Complete filtered listing, including video references that could not be normalized. */
export interface PlaylistMatchResult {
  readonly playlistId: string
  readonly items: PlaylistItemCandidate[]
  readonly nextCursor: null
  readonly inputErrors: PlaylistMatchInputError[]
}

/**
 * Reads all occurrences of the requested videos using the first successful page's authentication.
 *
 * @param request - Normalized playlist ID, unique video IDs in input order, and input errors.
 * @param apiKeyClient - Client used for the first page of the first valid video.
 * @param getActiveChannelClient - Obtains read access if that first page requires OAuth.
 * @param signal - Cancels page retrieval, authorization, and the final channel check.
 * @returns A promise resolving to all matches in playlist order and the input errors.
 * With no valid videos, the result succeeds without a lookup. A repeated entry ID or position
 * yields error 3006. Retrieval and authorization failures are returned without partial results.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const listMatchingPlaylistItems = async (
  request: ResolvedPlaylistMatchRequest,
  apiKeyClient: youtube_v3.Youtube,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<PlaylistMatchResult>> => {
  signal.throwIfAborted()
  const { playlistId, videoIds, inputErrors } = request
  const items: PlaylistItemCandidate[] = []
  const seenIds = new Set<string>()
  const seenPositions = new Set<number>()
  let youtubeClient = apiKeyClient
  let authMethod: PlaylistItemsAuthMethod = 'api-key'
  let confirmStillActive: ActiveChannelClient['confirmStillActive'] | undefined

  for (const [index, videoId] of videoIds.entries()) {
    const search = { playlistId, videoId }
    let page = await fetchPlaylistItemCandidatesPage(search, youtubeClient, authMethod, signal)
    signal.throwIfAborted()
    if (index === 0 && !page.ok && canRetryPlaylistReadWithOAuth(page.error)) {
      const active = await getActiveChannelClient('read', signal)
      signal.throwIfAborted()
      if (!active.ok) {
        return active
      }
      youtubeClient = active.data.youtubeClient
      authMethod = 'oauth'
      confirmStillActive = active.data.confirmStillActive
      page = await fetchPlaylistItemCandidatesPage(search, youtubeClient, authMethod, signal)
      signal.throwIfAborted()
    }
    if (!page.ok) {
      return page
    }

    const candidates = await fetchPlaylistItemCandidates(
      search,
      page.data,
      youtubeClient,
      authMethod,
      signal,
    )
    signal.throwIfAborted()
    if (!candidates.ok) {
      return candidates
    }
    for (const item of candidates.data) {
      if (seenIds.has(item.playlistItemId) || seenPositions.has(item.playlistPosition)) {
        return failure(EN.YOUTUBE_RESPONSE_INVALID)
      }
      seenIds.add(item.playlistItemId)
      seenPositions.add(item.playlistPosition)
      items.push(item)
    }
  }

  items.sort((a, b) => a.playlistPosition - b.playlistPosition)
  if (confirmStillActive !== undefined) {
    const confirmed = await confirmStillActive()
    signal.throwIfAborted()
    if (!confirmed.ok) {
      return confirmed
    }
  }
  return success({ playlistId, items, nextCursor: null, inputErrors: [...inputErrors] })
}
