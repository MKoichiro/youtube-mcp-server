import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { type Result, success } from '#src/result/index'
import { buildPlaylistItemsPage } from '#src/tools/playlistPagination/buildPlaylistPages'
import { resolvePlaylistItemsPageRequest } from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

import type { ListPlaylistItemsInput } from './schema/inputSchema.ts'
import type { ListPlaylistItemsPage } from './schema/structuredContentSchema.ts'

/**
 * Retrieves one page of items in the requested playlist using the active channel's authorization.
 *
 * @param input - Initial playlist ID or URL and optional page size (default 50), or a continuation
 * with the previous cursor.
 *
 * @param getActiveChannelClient - Resolves the channel, authorized client, and a final selection
 * check for this request.
 *
 * @param signal - Cancellation signal for the playlist request.
 * @returns A promise resolving to the normalized playlist ID, ordered items, and next cursor, or an
 * authorization, input, retrieval, or channel-selection failure. Empty playlists have no items and
 * the final cursor is null.
 * @throws Rejects with the abort reason on cancellation or with an unexpected processing error.
 */
export const handleListPlaylistItems = async (
  input: ListPlaylistItemsInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListPlaylistItemsPage>> => {
  signal.throwIfAborted()
  const active = await getActiveChannelClient('read', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId, youtubeClient, confirmStillActive } = active.data
  const request = resolvePlaylistItemsPageRequest(input, channelId)
  if (!request.ok) {
    return request
  }

  const page = await fetchPlaylistItemsPage(request.data, youtubeClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }
  return success(buildPlaylistItemsPage(page.data, request.data, channelId))
}
