import { z } from 'zod'

import { singleCommentIdSchema, threadIdSchema } from '#src/tools/commentWrite/inputFields'
import {
  commentFailureFields,
  commentPositionFields,
  createdCommentFields,
  requestedVideoSchema,
} from '#src/tools/commentWrite/outputFields'

/**
 * A reply request supplies the thread and parent, but no new reply ID.
 *
 * @example
 * ```json
 * { "videoId": "01234567890", "expectedActiveChannelId": "UC0123456789012345678901", "threadId": "thread-2", "parentCommentId": "parent-1" }
 * ```
 */
const requestedReplySchema = requestedVideoSchema.extend({
  threadId: threadIdSchema,
  parentCommentId: singleCommentIdSchema,
})

/**
 * The reply ID is separate from the parent ID confirmed before dispatch.
 *
 * @example
 * ```json
 * { "status": "replied", "videoId": "01234567890", "threadId": "thread-2", "commentType": "reply", "commentId": "reply-1", "parentCommentId": "parent-1", "authorChannelId": null, "moderationStatus": "heldForReview", "error": null }
 * ```
 */
const repliedFields = {
  status: z.literal('replied'),
  ...createdCommentFields,
  ...commentPositionFields.reply,
}

/**
 * A confirmed reply can have pending visibility or different original text.
 *
 * @example
 * ```json
 * { "status": "replied", "videoId": "01234567890", "threadId": "thread-2", "commentType": "reply", "commentId": "reply-1", "parentCommentId": "parent-1", "authorChannelId": null, "moderationStatus": "heldForReview", "textMatches": false, "returnedText": "Returned reply.", "error": null }
 * ```
 *
 * @example
 * ```json
 * { "status": "notExecuted", "requestedTarget": { "videoId": "01234567890", "expectedActiveChannelId": "UC0123456789012345678901", "threadId": "thread-2", "parentCommentId": "parent-1" }, "returnedText": null, "error": { "code": 3604, "message": "This channel cannot reply." } }
 * ```
 */
export const replyToCommentOutputSchema = z.discriminatedUnion('status', [
  z.discriminatedUnion('textMatches', [
    z.strictObject({
      ...repliedFields,
      textMatches: z.literal(true).nullable(),
      returnedText: z.null(),
    }),
    z.strictObject({ ...repliedFields, textMatches: z.literal(false), returnedText: z.string() }),
  ]),
  z.strictObject({
    ...commentFailureFields.notExecuted,
    requestedTarget: requestedReplySchema,
    returnedText: z.null(),
  }),
  z.strictObject({
    ...commentFailureFields.failed,
    requestedTarget: requestedReplySchema,
    returnedText: z.null(),
  }),
  z.strictObject({
    ...commentFailureFields.unconfirmed,
    requestedTarget: requestedReplySchema,
    returnedText: z.null(),
  }),
])

/**
 * Public result of replying to a parent comment, narrowed by status.
 *
 * @useDeclaredType
 */
export type ReplyToCommentResult = z.output<typeof replyToCommentOutputSchema>
