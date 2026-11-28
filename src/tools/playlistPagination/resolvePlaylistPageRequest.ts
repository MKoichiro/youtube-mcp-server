import { ERROR_NAMES as EN } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import type { ListMyPlaylistsInput } from '#src/tools/listMyPlaylists/schema/inputSchema'
import type { ListPlaylistItemsInput } from '#src/tools/listPlaylistItems/schema/inputSchema'
import type {
  PlaylistItemsPageRequest,
  PlaylistPageRequest,
} from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

import { DEFAULT_PLAYLIST_PAGE_SIZE } from './inputFields.ts'
import { decodePlaylistCursor } from './playlistCursorCodec.ts'

export type { PlaylistItemsPageRequest, PlaylistPageRequest }

/**
 * Resolves the API request for a page of owned playlists.
 *
 * @param input - Validated first-page settings or continuation cursor.
 * @param activeChannelId - Channel authorized for this request.
 * @returns Page size (default 50) and any continuation token, or error 2008 for an invalid cursor or
 * a tool or channel mismatch.
 */
export const resolveMyPlaylistsPageRequest = (
  input: ListMyPlaylistsInput,
  activeChannelId: string,
): Result<PlaylistPageRequest> => {
  if (input.cursor === undefined) {
    return success({ pageSize: input.pageSize ?? DEFAULT_PLAYLIST_PAGE_SIZE })
  }

  const cursor = decodePlaylistCursor(input.cursor)
  if (cursor?.tool !== 'list-my-playlists' || cursor.channelId !== activeChannelId) {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }
  return success({ pageSize: cursor.pageSize, pageToken: cursor.pageToken })
}

/**
 * Resolves the API request for a page of playlist items.
 *
 * @param input - Validated initial playlist reference and optional page size, or a continuation
 * cursor.
 *
 * @param activeChannelId - Channel authorized for this request.
 * @returns The normalized playlist ID, page size (default 50), and any continuation token. An
 * invalid playlist fails with 2007 and an invalid or mismatched cursor with 2008.
 */
export const resolvePlaylistItemsPageRequest = (
  input: ListPlaylistItemsInput,
  activeChannelId: string,
): Result<PlaylistItemsPageRequest> => {
  if (input.cursor === undefined) {
    const playlistId = normalizePlaylistId(input.playlist)
    if (!playlistId.ok) {
      return playlistId
    }
    return success({
      playlistId: playlistId.data,
      pageSize: input.pageSize ?? DEFAULT_PLAYLIST_PAGE_SIZE,
    })
  }

  const cursor = decodePlaylistCursor(input.cursor)
  if (cursor?.tool !== 'list-playlist-items' || cursor.channelId !== activeChannelId) {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }
  return success({
    playlistId: cursor.playlistId,
    pageSize: cursor.pageSize,
    pageToken: cursor.pageToken,
  })
}
