import type { youtube_v3 } from '@googleapis/youtube'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { parseChannelHandleResponse } from './parseChannelHandleResponse.ts'

/**
 * Resolves a normalized handle to a public channel ID.
 *
 * @param handle - Validated handle including its leading at sign.
 * @param youtubeClient - YouTube client used to send the lookup.
 * @param authMethod - Authentication method configured on that client, used to classify API errors.
 * @param signal - Cancels the request and response-body read.
 * @returns The channel ID, error 3235 for a complete lookup with no match, or a request or
 * response validation failure.
 * @throws Rejects with the signal's reason if the lookup is canceled.
 */
export const fetchChannelIdForHandle = async (
  handle: string,
  youtubeClient: youtube_v3.Youtube,
  authMethod: 'api-key' | 'oauth',
  signal: AbortSignal,
): Promise<Result<string>> => {
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.channels.list(
        {
          forHandle: handle,
          part: ['id'],
          maxResults: 2,
          fields: 'items/id,nextPageToken,prevPageToken,pageInfo/totalResults',
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'channels.list', authMethod, hasPageToken: false },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }

  const channel = parseChannelHandleResponse(response.data)
  if (!channel.ok) {
    return channel
  }
  if (channel.data === null) {
    return failure(EN.PUBLIC_CHANNEL_UNAVAILABLE, {
      params: { reason: 'Channel not found. Check the channel ID, handle, or URL' },
    })
  }
  return success(channel.data)
}
