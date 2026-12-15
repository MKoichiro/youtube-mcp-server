import { z } from 'zod'

import {
  commentTextSchema,
  commentWriteInputFields,
  singleCommentIdSchema,
  threadIdSchema,
} from '#src/tools/commentWrite/inputFields'

/**
 * Accepts one reply addressed to a specific parent comment in the given thread.
 *
 * @example
 * ```json
 * {
 *   "video": "01234567890",
 *   "threadId": "thread-2",
 *   "parentCommentId": "parent-1",
 *   "expectedActiveChannelId": "UC0123456789012345678901",
 *   "text": "The bridge is in Kyoto."
 * }
 * ```
 */
export const replyToCommentInputSchema = z.strictObject({
  ...commentWriteInputFields,
  threadId: threadIdSchema,
  parentCommentId: singleCommentIdSchema.describe(
    'The parentCommentId of the parent comment to reply to. Replies cannot be addressed directly.',
  ),
  text: commentTextSchema,
})

/**
 * Validated arguments for replying to a parent comment.
 *
 * @useDeclaredType
 */
export type ReplyToCommentInput = z.output<typeof replyToCommentInputSchema>
