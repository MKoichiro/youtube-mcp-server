import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

/**
 * Validates a complete handle lookup containing at most one channel.
 *
 * @example
 * ```json
 * { "items": [{ "id": "UCabcdefghijklmnopqrstuv" }], "pageInfo": { "totalResults": 1 } }
 * ```
 *
 * @example
 * ```json
 * { "items": [] }
 * ```
 */
const handleResponseSchema = z.object({
  items: z.array(z.object({ id: z.string().regex(CHANNEL_ID_REGEX) })).max(1),
  nextPageToken: z.literal('').nullish(),
  prevPageToken: z.literal('').nullish(),
  pageInfo: z.object({ totalResults: z.int().nonnegative().nullish() }).optional(),
})

/**
 * Recognizes the zero-count response returned when a handle lookup omits its empty items array.
 *
 * @example
 * ```json
 * { "pageInfo": { "totalResults": 0 } }
 * ```
 */
const emptyHandleResponseSchema = z.strictObject({
  pageInfo: z.strictObject({ totalResults: z.literal(0) }),
})

/**
 * Reads the channel ID returned by a public handle lookup.
 *
 * @param value - JSON response body from channels.list for a handle.
 * @returns The channel ID, null for a complete lookup with no match, or error 3006 for an invalid
 * response or a total count inconsistent with the items.
 */
export const parseChannelHandleResponse = (value: unknown): Result<string | null> => {
  const parsed = handleResponseSchema.safeParse(value)
  if (!parsed.success) {
    if (emptyHandleResponseSchema.safeParse(value).success) {
      return success(null)
    }
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }

  const { items, pageInfo } = parsed.data
  const totalResults = pageInfo?.totalResults
  if (totalResults != null && totalResults !== items.length) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }

  return success(items[0]?.id ?? null)
}
