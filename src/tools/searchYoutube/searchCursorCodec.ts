import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import {
  resolveSearchCriteria,
  searchFiltersSchema,
  searchTypesSchema,
} from '#src/searchConditions'

import { firstSearchPageInputSchema } from './schema/inputSchema.ts'

/**
 * Checks the criteria and position of one continuation. The channel, if present, is already an ID.
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "tool": "search-youtube",
 *   "conditions": { "type": ["video"], "q": "Kyoto", "videoCaption": "closedCaption" },
 *   "pageSize": 10,
 *   "pageToken": "next"
 * }
 * ```
 */
export const searchCursorSchema = z.strictObject({
  version: z.literal(1),
  tool: z.literal('search-youtube'),
  conditions: z
    .strictObject({
      type: searchTypesSchema.readonly(),
      channelId: z.string().regex(CHANNEL_ID_REGEX).exactOptional(),
      ...searchFiltersSchema.shape,
    })
    .refine((conditions) => {
      const resolved = resolveSearchCriteria(conditions, conditions.type)
      return 'type' in resolved && resolved.type.length === conditions.type.length
    }),
  pageSize: firstSearchPageInputSchema.shape.pageSize.unwrap(),
  pageToken: z.string().min(1),
})

/**
 * Contents of a cursor issued for the next search page.
 *
 * @useDeclaredType
 */
export type SearchCursorPayload = z.output<typeof searchCursorSchema>

/**
 * Serializes the schema-ordered fields, without padding.
 *
 * @param payload - Validated search cursor contents.
 * @returns The base64url encoding of the UTF-8 JSON.
 */
const serializeCursor = (payload: SearchCursorPayload): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')

/**
 * Carries the resolved search to the next page without storing state on the server.
 *
 * @param payload - Search conditions, page size and token for the next page, with version and tool.
 * @returns The string to publish as nextCursor.
 * @throws A ZodError if the payload does not describe a valid continuation.
 */
export const encodeSearchCursor = (payload: SearchCursorPayload): string =>
  serializeCursor(searchCursorSchema.parse(payload))

/**
 * Restores a continuation and checks the canonical spelling of its JSON and base64url encoding.
 *
 * @param cursor - The previous page's nextCursor, passed unchanged.
 * @returns Validated fields, or error 2015 for invalid contents or an encoding other than the one issued.
 */
export const decodeSearchCursor = (cursor: string): Result<SearchCursorPayload> => {
  if (cursor.length === 0 || /[^A-Za-z0-9_-]/.test(cursor)) {
    return failure(EN.INPUT_INVALID_SEARCH_CURSOR)
  }

  let value: unknown
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    return failure(EN.INPUT_INVALID_SEARCH_CURSOR)
  }

  const result = searchCursorSchema.safeParse(value)
  if (!result.success || serializeCursor(result.data) !== cursor) {
    return failure(EN.INPUT_INVALID_SEARCH_CURSOR)
  }
  return success(result.data)
}
