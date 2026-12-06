import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { VIDEO_ID_REGEX } from '#src/videoId'

import { commentPaginationInputFields } from './inputFields.ts'

const commonFields = {
  version: z.literal(1),
  viewerChannelId: z.string().regex(/^\S+$/u),
  pageSize: commentPaginationInputFields.pageSize.unwrap(),
  pageToken: z.string().min(1),
}

const threadFields = { ...commonFields, tool: z.literal('list-comment-threads') }

/**
 * Validates the next page's viewer, target, and listing conditions.
 *
 * @example
 * ```ts
 * const page = { version: 1, viewerChannelId: 'channel-1', pageSize: 20, pageToken: 'next' }
 * const threads = { ...page, tool: 'list-comment-threads' }
 * commentCursorSchema.parse({ ...threads, kind: 'video', videoId: '01234567890', order: 'relevance' })
 * commentCursorSchema.parse({ ...threads, kind: 'channel', channelId: 'UC0123456789012345678901', order: 'time' })
 * commentCursorSchema.parse({ ...page, tool: 'list-comment-replies', parentCommentId: 'parent-1' })
 * ```
 */
export const commentCursorSchema = z.union([
  z.strictObject({
    ...threadFields,
    kind: z.literal('video'),
    videoId: z.string().regex(VIDEO_ID_REGEX),
    order: z.enum(['time', 'relevance']),
  }),
  z.strictObject({
    ...threadFields,
    kind: z.literal('channel'),
    channelId: z.string().regex(CHANNEL_ID_REGEX),
    order: z.literal('time'),
  }),
  z.strictObject({
    ...commonFields,
    tool: z.literal('list-comment-replies'),
    parentCommentId: z.string().regex(/^\S+$/u),
  }),
])

/**
 * Conditions saved for the next page of parent comments or replies.
 *
 * @useDeclaredType
 */
export type CommentCursorPayload = z.output<typeof commentCursorSchema>

/**
 * Serializes validated fields in schema order.
 *
 * @param payload - Fields returned by the comment cursor schema.
 * @returns The base64url encoding of the UTF-8 JSON without padding.
 */
const serializeCursor = (payload: CommentCursorPayload): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')

/**
 * Encodes the conditions to publish as nextCursor.
 *
 * @param payload - Viewer, resolved target, and conditions for the next YouTube page.
 * @returns The cursor to include in the current response.
 * @throws A ZodError if the fields fail validation.
 */
export const encodeCommentCursor = (payload: CommentCursorPayload): string =>
  serializeCursor(commentCursorSchema.parse(payload))

/**
 * Reads the fields from a comment cursor and checks their canonical encoding.
 * The tool resuming the listing must compare the tool name and viewer with the current request.
 *
 * @param cursor - The nextCursor from a previous comment listing.
 * @returns The validated fields, or null if the contents or encoding are invalid.
 */
export const decodeCommentCursor = (cursor: string): CommentCursorPayload | null => {
  if (cursor.length === 0 || /[^A-Za-z0-9_-]/.test(cursor)) {
    return null
  }

  let value: unknown
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  const result = commentCursorSchema.safeParse(value)
  if (!result.success || serializeCursor(result.data) !== cursor) {
    return null
  }
  return result.data
}
