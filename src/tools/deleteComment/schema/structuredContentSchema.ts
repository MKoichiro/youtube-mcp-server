import { z } from 'zod'

import {
  commentFailureFields,
  commentPositionFields,
  confirmedCommentFields,
  requestedCommentSchema,
} from '#src/tools/commentWrite/outputFields'

/**
 * Deletions identify the one target without any text or moderation fields.
 *
 * @example
 * ```json
 * { "status": "deleted", "videoId": "01234567890", "threadId": "thread-2", "commentType": "topLevel", "commentId": "parent-1", "parentCommentId": null, "authorChannelId": "UC0123456789012345678901", "error": null }
 * ```
 *
 * @example
 * ```json
 * { "status": "unconfirmed", "requestedTarget": { "videoId": "01234567890", "expectedActiveChannelId": "UC0123456789012345678901", "threadId": "thread-2", "commentType": "reply", "commentId": "reply-1" }, "error": { "code": 3606, "message": "Check YouTube before trying again." } }
 * ```
 */
export const deleteCommentOutputSchema = z.discriminatedUnion('status', [
  z.discriminatedUnion('commentType', [
    z.strictObject({
      status: z.literal('deleted'),
      ...confirmedCommentFields,
      ...commentPositionFields.topLevel,
    }),
    z.strictObject({
      status: z.literal('deleted'),
      ...confirmedCommentFields,
      ...commentPositionFields.reply,
    }),
  ]),
  z.strictObject({ ...commentFailureFields.notExecuted, requestedTarget: requestedCommentSchema }),
  z.strictObject({ ...commentFailureFields.failed, requestedTarget: requestedCommentSchema }),
  z.strictObject({ ...commentFailureFields.unconfirmed, requestedTarget: requestedCommentSchema }),
])

/**
 * Public result of deleting a parent or reply, narrowed by status.
 *
 * @useDeclaredType
 */
export type DeleteCommentResult = z.output<typeof deleteCommentOutputSchema>
