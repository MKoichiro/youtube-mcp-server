import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { buildMyLikedVideosPage } from '#src/tools/playlistPagination/buildPlaylistPages'
import type { ChannelPlaylistPageInput } from '#src/tools/playlistPagination/channelPlaylistPageInputSchema'
import type { PlaylistItemsPage } from '#src/tools/playlistPagination/playlistItemsPageSchema'
import { resolveMyLikedVideosPageRequest } from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { fetchLikedPlaylistId } from '#src/youtubeDataApi/channels/fetchLikedPlaylistId'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

/**
 * Retrieves one page of Liked videos for the selected channel.
 *
 * @remarks
 * Every page reads the channel's current Liked videos playlist ID. On a continuation, this ID
 * must match the cursor before the handler reads any items.
 *
 * @param input - Validated first-page settings or a continuation cursor from this tool.
 * @param getActiveChannelClient - Resolves the selected channel, its OAuth client, and the final
 * selection check for this request.
 * @param signal - Cancels authorization, playlist lookup, item retrieval, and the final check.
 * @returns A promise resolving to the verified playlist ID, ordered items, and a cursor or null on
 * the final page. Authorization, cursor, retrieval, and channel-selection failures are returned.
 * @throws Rejects with the abort reason on cancellation or with an unexpected processing error.
 */
export const handleListMyLikedVideos = async (
  input: ChannelPlaylistPageInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<PlaylistItemsPage>> => {
  signal.throwIfAborted()
  const active = await getActiveChannelClient('read', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId, youtubeClient, confirmStillActive } = active.data
  const resolved = resolveMyLikedVideosPageRequest(input, channelId)
  if (!resolved.ok) {
    return resolved
  }

  const likedPlaylistId = await fetchLikedPlaylistId(channelId, youtubeClient, signal)
  signal.throwIfAborted()
  if (!likedPlaylistId.ok) {
    return likedPlaylistId
  }

  const { request, cursorPlaylistId } = resolved.data
  if (cursorPlaylistId !== undefined && cursorPlaylistId !== likedPlaylistId.data) {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }

  const itemsRequest = { ...request, playlistId: likedPlaylistId.data }
  const page = await fetchPlaylistItemsPage(itemsRequest, youtubeClient, 'oauth', signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }
  return success(buildMyLikedVideosPage(page.data, itemsRequest, channelId))
}
