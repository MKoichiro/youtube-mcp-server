import type { youtube_v3 } from '@googleapis/youtube'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { type Result, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { parseChannelBatch } from './parseChannelDetails.ts'

/** Maximum ID count for one public channels.list request. */
const MAX_CHANNEL_IDS = 50

/**
 * Checks channel existence without requiring a title or any other display field.
 *
 * @param channelIds - One to 50 distinct channel IDs requiring an existence check.
 * @param youtubeClient - Public API-key client.
 * @param signal - Cancels the request and body read.
 * @returns A promise resolving to the IDs found in a complete response, or a request or
 * validation failure. Only a successful response can establish that an ID was absent.
 * @throws RangeError for an invalid batch, or the caller's abort reason on cancellation.
 */
export const fetchExistingChannelIds = async (
  channelIds: readonly string[],
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ReadonlySet<string>>> => {
  signal.throwIfAborted()
  if (
    channelIds.length === 0 ||
    channelIds.length > MAX_CHANNEL_IDS ||
    new Set(channelIds).size !== channelIds.length ||
    channelIds.some((id) => !CHANNEL_ID_REGEX.test(id))
  ) {
    throw new RangeError('Expected one to 50 distinct channel IDs.')
  }
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.channels.list(
        {
          id: [...channelIds],
          part: ['id'],
          maxResults: MAX_CHANNEL_IDS,
          fields: 'items/id,nextPageToken,prevPageToken,pageInfo/totalResults',
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'channels.list', authMethod: 'api-key', hasPageToken: false },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  const batch = parseChannelBatch(response.data, channelIds)
  return batch.ok ? success(new Set(batch.data.map(({ id }) => id))) : batch
}
