import type { youtube_v3 } from '@googleapis/youtube'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { buildPlaylistItemsPage } from '#src/tools/playlistPagination/buildPlaylistPages'
import { resolvePlaylistItemsPageRequest } from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

import { canRetryPlaylistReadWithOAuth } from './canRetryPlaylistReadWithOAuth.ts'
import { listMatchingPlaylistItems, type PlaylistMatchResult } from './listMatchingPlaylistItems.ts'
import { resolvePlaylistMatchRequest } from './resolvePlaylistMatchRequest.ts'
import type { ListPlaylistItemsInput } from './schema/inputSchema.ts'
import type { ListPlaylistItemsPage } from './schema/structuredContentSchema.ts'

/**
 * Reads the first page with the API key. If access is denied or the playlist is not found,
 * the active channel's OAuth client makes one attempt to read the same page.
 * Continuations use the authentication method recorded in the cursor. A search returns all
 * matching entries in playlist order using the first successful page's authentication.
 *
 * @param input - Playlist with optional page size (default 50) or video references to match,
 * or a continuation with the previous cursor.
 *
 * @param apiKeyClient - Shared API-key client for first pages and API-key continuations.
 * @param getActiveChannelClient - Resolves the channel, authorized client, and a final selection
 * check for this request.
 *
 * @param signal - Cancellation signal for the playlist request.
 * @returns A promise resolving to the normalized playlist ID, ordered items, and next cursor, or an
 * authorization, input, retrieval, or channel-selection failure. Empty playlists have no items and
 * the final cursor is null. A search also returns input errors and always has a null cursor.
 * @throws Rejects with the abort reason on cancellation or with an unexpected processing error.
 */
export const handleListPlaylistItems = async (
  input: ListPlaylistItemsInput,
  apiKeyClient: youtube_v3.Youtube,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListPlaylistItemsPage | PlaylistMatchResult>> => {
  signal.throwIfAborted()

  if (input.match !== undefined) {
    const resolved = resolvePlaylistMatchRequest(input.playlist, input.match)
    if (!resolved.ok) {
      return resolved
    }
    return listMatchingPlaylistItems(resolved.data, apiKeyClient, getActiveChannelClient, signal)
  }

  // Resolve the input before opening the credential store.
  const resolved = resolvePlaylistItemsPageRequest(input)
  if (!resolved.ok) {
    return resolved
  }

  const { request, cursorChannelId } = resolved.data
  if (cursorChannelId === undefined || cursorChannelId === null) {
    const page = await fetchPlaylistItemsPage(request, apiKeyClient, 'api-key', signal)
    signal.throwIfAborted()
    if (page.ok) {
      return success(buildPlaylistItemsPage(page.data, request, null))
    }

    if (cursorChannelId === null || !canRetryPlaylistReadWithOAuth(page.error)) {
      return page
    }
  }

  // An OAuth continuation or an eligible first-page failure uses the selected channel.
  const active = await getActiveChannelClient('read', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId, youtubeClient, confirmStillActive } = active.data
  if (cursorChannelId !== undefined && cursorChannelId !== channelId) {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }

  const page = await fetchPlaylistItemsPage(request, youtubeClient, 'oauth', signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }
  return success(buildPlaylistItemsPage(page.data, request, channelId))
}
