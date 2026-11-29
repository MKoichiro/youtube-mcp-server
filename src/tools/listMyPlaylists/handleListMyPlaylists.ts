import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { type Result, success } from '#src/result/index'
import { buildMyPlaylistsPage } from '#src/tools/playlistPagination/buildPlaylistPages'
import { resolveMyPlaylistsPageRequest } from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { fetchMyPlaylistsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

import type { ListMyPlaylistsInput } from './schema/inputSchema.ts'
import type { ListMyPlaylistsPage } from './schema/structuredContentSchema.ts'

/**
 * Retrieves one page of playlists owned by the selected channel.
 *
 * @param input - Validated first request with an optional page size or continuation with the
 * previous cursor.
 *
 * @param getActiveChannelClient - Resolves the active channel, its authorized client, and a final
 * selection check for this request.
 *
 * @param signal - Cancellation signal for the playlist request.
 * @returns A promise resolving to playlists in API order and a cursor, null on the final page, or an
 * authorization, cursor, retrieval, or channel-selection failure.
 * @throws Rejects with the abort reason on cancellation or with an unexpected processing error.
 */
export const handleListMyPlaylists = async (
  input: ListMyPlaylistsInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListMyPlaylistsPage>> => {
  signal.throwIfAborted()
  const active = await getActiveChannelClient('read', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId, youtubeClient, confirmStillActive } = active.data
  const request = resolveMyPlaylistsPageRequest(input, channelId)
  if (!request.ok) {
    return request
  }

  const page = await fetchMyPlaylistsPage(request.data, youtubeClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }
  return success(buildMyPlaylistsPage(page.data, request.data, channelId))
}
