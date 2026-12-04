import { ERROR_NAMES as EN } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import type { ListMyPlaylistsInput } from '#src/tools/listMyPlaylists/schema/inputSchema'
import type { ListPlaylistItemsPageInput } from '#src/tools/listPlaylistItems/schema/inputSchema'
import type { ChannelPlaylistsPageRequest } from '#src/youtubeDataApi/playlists/fetchChannelPlaylistsPage'
import type {
  PlaylistItemsPageRequest,
  PlaylistPageRequest,
} from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

import type { ChannelPlaylistPageInput } from './channelPlaylistPageInputSchema.ts'
import { DEFAULT_PLAYLIST_PAGE_SIZE } from './inputFields.ts'
import { decodePlaylistCursor } from './playlistCursorCodec.ts'

export type { PlaylistItemsPageRequest, PlaylistPageRequest }

/** API parameters and the channel identity carried by a playlist-items cursor. */
export interface ResolvedPlaylistItemsPageRequest {
  readonly request: PlaylistItemsPageRequest
  /** Omitted on the first page, null for API-key access, or the OAuth channel ID. */
  readonly cursorChannelId?: string | null
}

/** Page settings and the playlist identity to verify before reading more Liked videos. */
export interface ResolvedMyLikedVideosPageRequest {
  readonly request: PlaylistPageRequest
  /** Present on continuations for comparison with the channel's current Liked videos playlist ID. */
  readonly cursorPlaylistId?: string
}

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
 * Resolves the API request and cursor identity before selecting a playlist-items client.
 *
 * @param input - Validated initial playlist reference and optional page size, or a continuation
 * cursor.
 * @returns The page parameters and, for a continuation, the channel identity from the cursor.
 * An invalid playlist reference fails with 2007 and an invalid or wrong-tool cursor with 2008.
 */
export const resolvePlaylistItemsPageRequest = (
  input: ListPlaylistItemsPageInput,
): Result<ResolvedPlaylistItemsPageRequest> => {
  if (input.cursor === undefined) {
    const playlistId = normalizePlaylistId(input.playlist)
    if (!playlistId.ok) {
      return playlistId
    }
    return success({
      request: {
        playlistId: playlistId.data,
        pageSize: input.pageSize ?? DEFAULT_PLAYLIST_PAGE_SIZE,
      },
    })
  }

  const cursor = decodePlaylistCursor(input.cursor)
  if (cursor?.tool !== 'list-playlist-items') {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }
  return success({
    request: {
      playlistId: cursor.playlistId,
      pageSize: cursor.pageSize,
      pageToken: cursor.pageToken,
    },
    cursorChannelId: cursor.channelId,
  })
}

/**
 * Resolves page settings for the active channel's Liked videos.
 *
 * @param input - Validated first-page settings or a continuation cursor.
 * @param activeChannelId - ID of the channel selected for this request.
 * @returns The page size (default 50 on the first page). A continuation also returns the page token
 * and the playlist ID to verify. An invalid cursor or a tool or channel mismatch returns error 2008.
 */
export const resolveMyLikedVideosPageRequest = (
  input: ChannelPlaylistPageInput,
  activeChannelId: string,
): Result<ResolvedMyLikedVideosPageRequest> => {
  if (input.cursor === undefined) {
    return success({ request: { pageSize: input.pageSize ?? DEFAULT_PLAYLIST_PAGE_SIZE } })
  }

  const cursor = decodePlaylistCursor(input.cursor)
  if (cursor?.tool !== 'list-my-liked-videos' || cursor.channelId !== activeChannelId) {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }
  return success({
    request: { pageSize: cursor.pageSize, pageToken: cursor.pageToken },
    cursorPlaylistId: cursor.playlistId,
  })
}

/**
 * Restores the request for the next page of a specified channel's public playlists.
 *
 * @param cursor - Cursor supplied as the only input to list-channel-playlists.
 * @returns The target channel ID, page size, and YouTube page token, or error 2008 if the
 * cursor is invalid or belongs to another tool.
 */
export const resolveChannelPlaylistsContinuation = (
  cursor: string,
): Result<ChannelPlaylistsPageRequest> => {
  const payload = decodePlaylistCursor(cursor)
  if (payload?.tool !== 'list-channel-playlists') {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }
  return success({
    channelId: payload.targetChannelId,
    pageSize: payload.pageSize,
    pageToken: payload.pageToken,
  })
}
