import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { parseChannelHandleResponse } from './parseChannelHandleResponse.ts'

/**
 * Looks up one normalized handle without turning an empty response into a request failure.
 *
 * @param handle - Validated handle including its leading at sign.
 * @param youtubeClient - YouTube client used to send the lookup.
 * @param authMethod - Authentication method configured on that client, used to classify API errors.
 * @param signal - Cancels the request and response-body read.
 * @returns A promise resolving to the channel ID, null on a complete lookup without a match,
 * or an API or response failure. HTTP rejections remain failures even when mapped to 3235.
 * @throws Rejects with the signal's reason if the lookup is canceled.
 */
export const lookupChannelIdForHandle = async (
  handle: string,
  youtubeClient: youtube_v3.Youtube,
  authMethod: 'api-key' | 'oauth',
  signal: AbortSignal,
): Promise<Result<string | null>> => {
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
  return response.ok ? parseChannelHandleResponse(response.data) : response
}
