import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { parseLikedPlaylistId } from './parseLikedPlaylistId.ts'

/**
 * Retrieves the Liked videos playlist ID for the selected channel using its OAuth client.
 *
 * @param expectedChannelId - ID of the channel selected for this read.
 * @param youtubeClient - YouTube client authorized for that channel.
 * @param signal - Cancels the request and response-body read.
 * @returns The verified playlist ID, or a retrieval or channel validation failure.
 * @throws Rejects with the signal's reason if the request is canceled.
 */
export const fetchLikedPlaylistId = async (
  expectedChannelId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<string>> => {
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.channels.list(
        {
          mine: true,
          part: ['contentDetails'],
          maxResults: 2,
          fields:
            'items(id,contentDetails/relatedPlaylists/likes),nextPageToken,prevPageToken,pageInfo/totalResults',
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'channels.list', authMethod: 'oauth', hasPageToken: false },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parseLikedPlaylistId(response.data, expectedChannelId)
}
