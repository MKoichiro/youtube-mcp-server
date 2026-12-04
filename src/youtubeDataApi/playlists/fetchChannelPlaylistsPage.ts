import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { createChannelPlaylistsListParams } from './createPlaylistListParams.ts'
import type { PlaylistPageRequest } from './fetchPlaylistPages.ts'
import {
  type ChannelPlaylistsApiPage,
  parseChannelPlaylistsResponse,
} from './parseChannelPlaylistsResponse.ts'

/** Page size, optional continuation token, and resolved ID of the channel being listed. */
export interface ChannelPlaylistsPageRequest extends PlaylistPageRequest {
  readonly channelId: string
}

/**
 * Fetches one page of public playlists for the specified channel.
 *
 * @param request - Resolved channel ID, page size, and optional YouTube continuation token.
 * @param youtubeClient - Server API-key client used for every page.
 * @param signal - Cancels the request and response-body read.
 * @returns A promise resolving to verified public playlists and the next token (null on the last
 * page), or a retrieval or response validation failure.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchChannelPlaylistsPage = async (
  request: ChannelPlaylistsPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ChannelPlaylistsApiPage>> => {
  const params = createChannelPlaylistsListParams(
    request.channelId,
    request.pageSize,
    request.pageToken,
  )
  const response = await requestYoutubeApi(
    (options) => youtubeClient.playlists.list(params, { ...options, redirect: 'error' }),
    signal,
    {
      method: 'playlists.list',
      authMethod: 'api-key',
      hasPageToken: params.pageToken !== undefined,
    },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parseChannelPlaylistsResponse(response.data)
}
