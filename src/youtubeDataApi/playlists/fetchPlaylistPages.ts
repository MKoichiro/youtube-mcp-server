import type { youtube_v3 } from '@googleapis/youtube'

import type { PlaylistItemsAuthMethod } from '#src/youtubeDataApi/mapYoutubeApiError'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import {
  createMyPlaylistsListParams,
  createPlaylistItemsListParams,
} from './createPlaylistListParams.ts'
import { parseMyPlaylistsResponse, parsePlaylistItemsResponse } from './parsePlaylistResponses.ts'

/** Playlist listing parameters. Only continuation requests include a page token. */
export interface PlaylistPageRequest {
  readonly pageSize: number
  readonly pageToken?: string
}

/** Playlist item request parameters. Every page uses the normalized playlist ID. */
export interface PlaylistItemsPageRequest extends PlaylistPageRequest {
  readonly playlistId: string
}

/**
 * Fetches one page of playlists owned by the active channel using playlists.list.
 *
 * @param request - Page size and optional continuation token.
 * @param youtubeClient - Client authorized for the channel selected for this request.
 * @param signal - Request cancellation signal.
 * @returns A promise resolving to playlists and the next token (null on the last page), a retrieval
 * failure, or error 3006 for a malformed response.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchMyPlaylistsPage = async (
  request: PlaylistPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
) => {
  const params = createMyPlaylistsListParams(request.pageSize, request.pageToken)
  const response = await requestYoutubeApi(
    (options) => youtubeClient.playlists.list(params, { ...options, redirect: 'error' }),
    signal,
    { method: 'playlists.list', authMethod: 'oauth', hasPageToken: params.pageToken !== undefined },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parseMyPlaylistsResponse(response.data)
}

/**
 * Fetches one page of playlist items using playlistItems.list.
 *
 * @param request - Normalized playlist ID, page size, and optional continuation token.
 * @param youtubeClient - Client selected to retrieve this page.
 * @param authMethod - Authentication method used by youtubeClient for this request.
 * @param signal - Request cancellation signal.
 * @returns A promise resolving to the ordered items and next token (null on the last page), a
 * retrieval failure, or error 3006 for a malformed response. An accessible empty playlist succeeds
 * with an empty array.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchPlaylistItemsPage = async (
  request: PlaylistItemsPageRequest,
  youtubeClient: youtube_v3.Youtube,
  authMethod: PlaylistItemsAuthMethod,
  signal: AbortSignal,
) => {
  const params = createPlaylistItemsListParams(
    request.playlistId,
    request.pageSize,
    request.pageToken,
  )
  const response = await requestYoutubeApi(
    (options) => youtubeClient.playlistItems.list(params, { ...options, redirect: 'error' }),
    signal,
    { method: 'playlistItems.list', authMethod, hasPageToken: params.pageToken !== undefined },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parsePlaylistItemsResponse(response.data)
}
