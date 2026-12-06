import type { youtube_v3 } from '@googleapis/youtube'

import { normalizeChannelReference } from '#src/channelReference'
import { type Result, success } from '#src/result/index'
import { DEFAULT_PLAYLIST_PAGE_SIZE } from '#src/tools/playlistPagination/inputFields'
import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import { resolveChannelPlaylistsContinuation } from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import {
  type ChannelPlaylistsPageRequest,
  fetchChannelPlaylistsPage,
} from '#src/youtubeDataApi/playlists/fetchChannelPlaylistsPage'

import type { ListChannelPlaylistsInput } from './schema/inputSchema.ts'
import type { ListChannelPlaylistsPage } from './schema/structuredContentSchema.ts'

/**
 * Resolves the channel and page settings for one public playlist request.
 *
 * @param input - Validated channel reference and optional page size, or a continuation cursor.
 * @param apiKeyClient - Server API-key client used to look up a handle on the first page.
 * @param signal - Cancels the handle lookup.
 * @returns The channel ID, page size, and any continuation token, or an input or lookup failure.
 * @throws Rejects with the abort reason if the handle lookup is canceled.
 */
const resolvePageRequest = async (
  input: ListChannelPlaylistsInput,
  apiKeyClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ChannelPlaylistsPageRequest>> => {
  if (input.cursor !== undefined) {
    return resolveChannelPlaylistsContinuation(input.cursor)
  }

  const reference = normalizeChannelReference(input.channel)
  if (!reference.ok) {
    return reference
  }

  const channelId =
    reference.data.kind === 'id'
      ? success(reference.data.channelId)
      : await fetchChannelIdForHandle(reference.data.handle, apiKeyClient, 'api-key', signal)
  if (!channelId.ok) {
    return channelId
  }
  return success({
    channelId: channelId.data,
    pageSize: input.pageSize ?? DEFAULT_PLAYLIST_PAGE_SIZE,
  })
}

/**
 * Retrieves one page of public playlists for the specified channel.
 *
 * @param input - Validated first-page input or a cursor from the previous page.
 * @param apiKeyClient - Server API-key client used for both handle lookup and playlist retrieval.
 * @param signal - Cancels the lookup and page request.
 * @returns A promise resolving to the channel ID, ordered public playlists, and next cursor,
 * or an input, lookup, or retrieval failure. The cursor is null on the final page.
 * @throws Rejects with the abort reason on cancellation or with an unexpected processing error.
 */
export const handleListChannelPlaylists = async (
  input: ListChannelPlaylistsInput,
  apiKeyClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ListChannelPlaylistsPage>> => {
  signal.throwIfAborted()
  const request = await resolvePageRequest(input, apiKeyClient, signal)
  signal.throwIfAborted()
  if (!request.ok) {
    return request
  }

  const page = await fetchChannelPlaylistsPage(request.data, apiKeyClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const { channelId, pageSize } = request.data
  const { playlists, nextPageToken } = page.data
  return success({
    channelId,
    playlists: [...playlists],
    nextCursor:
      nextPageToken === null
        ? null
        : encodePlaylistCursor({
            version: 1,
            tool: 'list-channel-playlists',
            channelId: null,
            targetChannelId: channelId,
            pageSize,
            pageToken: nextPageToken,
          }),
  })
}
