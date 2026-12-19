import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import {
  type ChannelDetailFields,
  type ChannelMetadata,
  createChannelDetailsSchema,
} from './channelDetailsSchema.ts'
import { parseChannelHandleResponse } from './parseChannelHandleResponse.ts'
import { parseSingleChannel } from './parseSingleChannel.ts'

/**
 * Verifies identifiers and pagination without interpreting the other fields of each row.
 *
 * @example
 * ```json
 * { "items": [{ "id": "UCabcdefghijklmnopqrstuv" }], "pageInfo": { "totalResults": 1 } }
 * ```
 *
 * @example
 * ```json
 * { "pageInfo": { "totalResults": 0 } }
 * ```
 */
const batchSchema = z.object({
  items: z.array(z.looseObject({ id: z.string().regex(CHANNEL_ID_REGEX) })).optional(),
  nextPageToken: z.literal('').nullish(),
  prevPageToken: z.literal('').nullish(),
  pageInfo: z.object({ totalResults: z.int().nonnegative().nullish() }).optional(),
})

/**
 * Ensures that the response can be matched to one complete batch before checking display fields.
 *
 * @param value - Response body for an ID lookup.
 * @param channelIds - Distinct IDs in the request.
 * @returns The identified rows in response order, or 3006 for ambiguous rows or pagination.
 */
export const parseChannelBatch = (
  value: unknown,
  channelIds: readonly string[],
): Result<readonly { readonly id: string }[]> => {
  const page = batchSchema.safeParse(value)
  if (!page.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }
  const { items, pageInfo } = page.data
  const total = pageInfo?.totalResults
  if (items === undefined) {
    return total === 0 ? success([]) : failure(EN.YOUTUBE_RESPONSE_INVALID)
  }
  if (total != null && total !== items.length) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }
  const remaining = new Set(channelIds)
  for (const { id } of items) {
    if (!remaining.delete(id)) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
  }
  return success(items)
}

/** A missing key indicates a complete lookup without a match. An invalid row keeps its own error. */
export type ChannelDetailsById = ReadonlyMap<string, Result<ChannelMetadata>>

/**
 * Reads public details without letting one malformed display field invalidate an identified peer.
 *
 * @param value - Successful channels.list response for a batch of IDs.
 * @param channelIds - Requested channel IDs.
 * @param fields - Optional display fields to inspect.
 * @returns Results by returned ID, or error 3006 when the entire batch cannot be matched.
 */
export const parseChannelDetails = (
  value: unknown,
  channelIds: readonly string[],
  fields: ChannelDetailFields,
): Result<ChannelDetailsById> => {
  const batch = parseChannelBatch(value, channelIds)
  if (!batch.ok) {
    return batch
  }
  const schema = createChannelDetailsSchema(fields, false)
  const details = new Map<string, Result<ChannelMetadata>>()
  for (const row of batch.data) {
    const parsed = schema.safeParse(row)
    details.set(
      row.id,
      parsed.success ? success(parsed.data) : failure(EN.YOUTUBE_RESPONSE_INVALID),
    )
  }
  return success(details)
}

/**
 * Reads the full row from the original response after checking its handle-to-ID mapping.
 *
 * @param value - Successful channels.list response for a handle.
 * @param fields - Optional display fields to inspect.
 * @returns The channel, null for a complete lookup with no match, or 3006 for an invalid response.
 */
export const parseChannelDetailsForHandle = (
  value: unknown,
  fields: ChannelDetailFields,
): Result<ChannelMetadata | null> => {
  const id = parseChannelHandleResponse(value)
  if (!id.ok) {
    return id
  }
  if (id.data === null) {
    return success(null)
  }
  // The ID parser returns only the identifier. Read the other fields from the same response.
  const parsed = z
    .object({ items: z.tuple([createChannelDetailsSchema(fields, false)]) })
    .safeParse(value)
  return parsed.success ? success(parsed.data.items[0]) : failure(EN.YOUTUBE_RESPONSE_INVALID)
}

/**
 * Checks the authorized identity before inspecting any display fields.
 *
 * @param value - Successful channels.list response for the owner.
 * @param expectedChannelId - Channel selected when the authorization was obtained.
 * @param fields - Optional display fields to inspect.
 * @returns One matching channel, 3205 for an unconfirmed owner, 3211 for a different owner,
 * or 3006 for malformed response data.
 */
export const parseMyChannelDetails = (
  value: unknown,
  expectedChannelId: string,
  fields: ChannelDetailFields,
): Result<ChannelMetadata> => {
  const channel = parseSingleChannel(value)
  if (!channel.ok) {
    return channel
  }
  if (channel.data.id !== expectedChannelId) {
    return failure(EN.AUTH_CHANNEL_TOKEN_MISMATCH)
  }
  const parsed = createChannelDetailsSchema(fields, true).safeParse(channel.data)
  return parsed.success ? success(parsed.data) : failure(EN.YOUTUBE_RESPONSE_INVALID)
}
