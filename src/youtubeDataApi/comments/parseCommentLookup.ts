import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

/**
 * Reads a single comment or thread ID without whitespace or list separators.
 *
 * @example
 * ```ts
 * commentLookupIdSchema.parse('parent-1')
 * ```
 */
export const commentLookupIdSchema = z.string().regex(/^[^\s,]+$/u)

/**
 * Reads ownership and attachment fields for a write, regardless of moderation status.
 *
 * @example
 * ```ts
 * commentLookupSnippetSchema.parse({ authorChannelId: { value: 'UCabcdefghijklmnopqrstuv' } })
 * ```
 */
export const commentLookupSnippetSchema = z.object({
  authorChannelId: z.object({ value: z.string().regex(CHANNEL_ID_REGEX).nullish() }).nullish(),
  imageUrl: z.string().nullish(),
})

/**
 * Accepts at most one result for a request containing one ID.
 *
 * @example
 * ```ts
 * commentLookupResponseSchema.parse({ items: [] })
 * ```
 */
const commentLookupResponseSchema = z.object({ items: z.array(z.unknown()).max(1) })

/**
 * Validates the response to an ID lookup before the tool checks the requested relationships.
 *
 * @typeParam Item - Fields needed from the thread or comment identified by the request.
 * @param data - Unvalidated YouTube response body.
 * @param id - Single ID sent to YouTube.
 * @param target - Resource to identify in the error for an empty result.
 * @param itemSchema - Schema for the resource returned by the requested method.
 * @returns The matching item, error 3014 for an empty result, or error 3006 for malformed
 * data, multiple rows or a different ID.
 */
export const parseCommentLookup = <Item extends { readonly id: string }>(
  data: unknown,
  id: string,
  target: 'comment thread' | 'reply',
  itemSchema: z.ZodType<Item>,
): Result<Item> => {
  const response = commentLookupResponseSchema.safeParse(data)
  if (!response.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(response.error) },
    })
  }
  if (response.data.items.length === 0) {
    return failure(EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, { params: { target } })
  }

  const item = itemSchema.safeParse(response.data.items[0])
  if (!item.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(item.error, ['items', 0]) },
    })
  }
  return item.data.id === id ? success(item.data) : failure(EN.YOUTUBE_RESPONSE_INVALID)
}
