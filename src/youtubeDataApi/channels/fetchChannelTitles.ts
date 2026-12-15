import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

/** Maximum number of registered channel IDs per title lookup. */
export const CHANNEL_TITLE_BATCH_SIZE = 50

/**
 * Reads the channel IDs and any public titles returned for one batch.
 *
 * @example
 * ```json
 * { "items": [{ "id": "channel-one", "snippet": { "title": "Study" } }, { "id": "channel-two" }] }
 * ```
 */
const channelTitlesSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().regex(/^\S+$/u),
      snippet: z.object({ title: z.string().nullish() }).nullish(),
    }),
  ),
})

/**
 * Looks up the current public titles of one batch of registered channels.
 *
 * @param channelIds - One to 50 distinct channel IDs from the authorization store.
 * @param youtubeClient - YouTube client configured with the server's API key.
 * @param signal - Cancels the request and response-body read.
 * @returns A promise resolving to a map keyed by every requested ID, with null for missing
 * channels or missing or blank titles. A malformed, unexpected or duplicate row fails the
 * entire batch with error 3006. Request failures are returned unchanged.
 * @throws Rejects with the signal's reason on cancellation or a RangeError for an invalid batch size.
 */
export const fetchChannelTitles = async (
  channelIds: readonly string[],
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ReadonlyMap<string, string | null>>> => {
  signal.throwIfAborted()
  if (channelIds.length === 0 || channelIds.length > CHANNEL_TITLE_BATCH_SIZE) {
    throw new RangeError(
      `A title lookup requires between 1 and ${CHANNEL_TITLE_BATCH_SIZE} channel IDs.`,
    )
  }

  const remainingIds = new Set(channelIds)
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.channels.list(
        {
          id: [...channelIds],
          part: ['snippet'],
          maxResults: CHANNEL_TITLE_BATCH_SIZE,
          fields: 'items(id,snippet/title)',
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

  const parsed = channelTitlesSchema.safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }

  const titles = new Map<string, string | null>()
  for (const { id, snippet } of parsed.data.items) {
    if (!remainingIds.delete(id)) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
    const title = snippet?.title
    titles.set(id, title?.trim() ? title : null)
  }
  for (const id of remainingIds) {
    titles.set(id, null)
  }
  return success(titles)
}
