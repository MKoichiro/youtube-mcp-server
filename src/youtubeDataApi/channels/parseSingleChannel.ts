import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * Validates the list of channel items and the metadata used to detect other pages.
 *
 * @example
 * ```json
 * { "items": [{ "id": "channel-one" }], "pageInfo": { "totalResults": 1 } }
 * ```
 */
const channelListSchema = z.object({
  items: z.array(z.unknown()),
  nextPageToken: z.string().nullish(),
  prevPageToken: z.string().nullish(),
  pageInfo: z.object({ totalResults: z.int().nonnegative().nullish() }).optional(),
})

/**
 * Validates the channel ID and retains other fields for the caller to validate.
 *
 * @example
 * ```json
 * { "id": "channel-one", "contentDetails": { "relatedPlaylists": { "likes": "LL123" } } }
 * ```
 */
const channelSchema = z.looseObject({
  id: z.string().regex(/^\S+$/u),
})

/**
 * Identifies the single channel returned for the current authorization.
 *
 * @param value - First `channels.list` response for `mine: true`, including channel IDs and pagination fields.
 * @returns The channel item with its validated ID, error 3006 for a malformed page, or error 3205
 * if the response does not identify exactly one channel.
 */
export const parseSingleChannel = (value: unknown): Result<z.output<typeof channelSchema>> => {
  const page = channelListSchema.safeParse(value)
  if (!page.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }

  const { items, nextPageToken, prevPageToken, pageInfo } = page.data
  const totalResults = pageInfo?.totalResults ?? items.length
  if (items.length !== 1 || totalResults !== 1 || nextPageToken || prevPageToken) {
    return failure(EN.AUTH_CHANNEL_UNCONFIRMED)
  }

  const channel = channelSchema.safeParse(items[0])
  if (!channel.success) {
    return failure(EN.AUTH_CHANNEL_UNCONFIRMED)
  }
  return success(channel.data)
}
