import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

import { firstSubscriptionPageInputSchema } from './schema/inputSchema.ts'

/**
 * Stores the selected channel, listing conditions and next YouTube page token.
 *
 * @example
 * ```json
 * {
 *   "version": 1, "tool": "list-my-subscriptions", "channelId": "UC0123456789012345678901",
 *   "order": "activity", "pageSize": 20, "descriptionMaxChars": 0, "pageToken": "next"
 * }
 * ```
 */
export const subscriptionCursorSchema = z.strictObject({
  version: z.literal(1),
  tool: z.literal('list-my-subscriptions'),
  channelId: z.string().regex(CHANNEL_ID_REGEX),
  order: firstSubscriptionPageInputSchema.shape.order.unwrap(),
  pageSize: firstSubscriptionPageInputSchema.shape.pageSize.unwrap(),
  descriptionMaxChars: firstSubscriptionPageInputSchema.shape.descriptionMaxChars.unwrap(),
  pageToken: z.string().min(1),
})

/**
 * Validated fields of a subscription listing cursor.
 *
 * @useDeclaredType
 */
export type SubscriptionCursorPayload = z.output<typeof subscriptionCursorSchema>

/**
 * Serializes validated fields in schema order.
 *
 * @param payload - Subscription cursor fields in canonical order.
 * @returns The base64url encoding of the UTF-8 JSON without padding.
 */
const serializeCursor = (payload: SubscriptionCursorPayload): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')

/**
 * Carries the listing conditions to the next page without storing any subscriptions.
 *
 * @param payload - Selected channel, settings and nonempty token for the next request.
 * @returns The cursor to publish as nextCursor.
 * @throws A ZodError if the fields do not describe a valid continuation.
 */
export const encodeSubscriptionCursor = (payload: SubscriptionCursorPayload): string =>
  serializeCursor(subscriptionCursorSchema.parse(payload))

/**
 * Checks the contents and canonical encoding before any authorization or listing request.
 * The handler must still compare the channel ID with the current selection.
 *
 * @param cursor - Unmodified nextCursor from the previous page.
 * @returns The validated continuation, or error 2017 for invalid fields or encoding.
 */
export const decodeSubscriptionCursor = (cursor: string): Result<SubscriptionCursorPayload> => {
  if (cursor.length === 0 || /[^A-Za-z0-9_-]/.test(cursor)) {
    return failure(EN.INPUT_INVALID_SUBSCRIPTION_CURSOR)
  }
  let value: unknown
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    return failure(EN.INPUT_INVALID_SUBSCRIPTION_CURSOR)
  }
  const result = subscriptionCursorSchema.safeParse(value)
  if (!result.success || serializeCursor(result.data) !== cursor) {
    return failure(EN.INPUT_INVALID_SUBSCRIPTION_CURSOR)
  }
  return success(result.data)
}
