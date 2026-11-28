import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * Validates the channel list envelope before checking that it describes one channel.
 *
 * @example
 * ```json
 * {
 *   "items": [
 *     {
 *       "id": "channel-1"
 *     }
 *   ],
 *   "pageInfo": {
 *     "totalResults": 1
 *   }
 * }
 * ```
 */
const channelListSchema = z.object({
  items: z.array(z.unknown()),
  nextPageToken: z.string().nullish(),
  prevPageToken: z.string().nullish(),
  pageInfo: z.object({ totalResults: z.int().nonnegative().nullish() }).optional(),
})

/**
 * Accepts one channel with a nonempty ID. An unusable snippet becomes `null`.
 *
 * @example
 * ```json
 * [
 *   {
 *     "id": "channel-1",
 *     "snippet": {
 *       "title": "Example channel"
 *     }
 *   }
 * ]
 * ```
 */
const singleChannelSchema = z.tuple([
  z.object({
    id: z.string().regex(/^\S+$/u),
    snippet: z
      .object({ title: z.string().refine((title) => title.trim().length > 0) })
      .nullable()
      .catch(null),
  }),
])

/** YouTube channel uniquely identified by this authorization. */
export interface LoginChannel {
  readonly channelId: string
  /** Channel title, or `null` if unavailable. */
  readonly displayName: string | null
}

/**
 * Identify exactly one authorized channel from the first `channels.list` response.
 *
 * @param value - Response for `mine: true` without a page token. Partial responses must include IDs and pagination fields.
 * @returns The channel ID and display name, or a failure for a malformed page or an ambiguous channel.
 */
export const parseLoginChannel = (value: unknown): Result<LoginChannel> => {
  const page = channelListSchema.safeParse(value)
  if (!page.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }

  const { items, nextPageToken, prevPageToken, pageInfo } = page.data
  const totalResults = pageInfo?.totalResults ?? items.length
  const channel = singleChannelSchema.safeParse(items)
  if (!channel.success || totalResults !== 1 || nextPageToken || prevPageToken) {
    return failure(EN.AUTH_CHANNEL_UNCONFIRMED)
  }

  const [{ id, snippet }] = channel.data
  return success({ channelId: id, displayName: snippet?.title ?? null })
}
