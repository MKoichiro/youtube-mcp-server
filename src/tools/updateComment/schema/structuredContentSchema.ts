import { z } from 'zod'

import { moderationStatusSchema } from '#src/commentWrite'
import {
  commentFailureFields,
  commentPositionFields,
  confirmedCommentFields,
  requestedCommentSchema,
} from '#src/tools/commentWrite/outputFields'

/**
 * An edit succeeds only when the original text matches the submitted text exactly.
 *
 * @example
 * ```json
 * { "status": "updated", "videoId": "01234567890", "threadId": "thread-2", "commentId": "reply-1", "authorChannelId": "UC0123456789012345678901", "moderationStatus": "published", "returnedText": null, "error": null }
 * ```
 */
const updatedFields = {
  status: z.literal('updated'),
  ...confirmedCommentFields,
  moderationStatus: moderationStatusSchema,
  returnedText: z.null(),
}

/**
 * An unconfirmed edit can include different original text for a verified target.
 *
 * @example
 * ```json
 * { "status": "updated", "videoId": "01234567890", "threadId": "thread-2", "commentType": "reply", "commentId": "reply-1", "parentCommentId": "parent-1", "authorChannelId": "UC0123456789012345678901", "moderationStatus": "published", "returnedText": null, "error": null }
 * ```
 *
 * @example
 * ```json
 * { "status": "unconfirmed", "requestedTarget": { "videoId": "01234567890", "expectedActiveChannelId": "UC0123456789012345678901", "threadId": "thread-2", "commentType": "reply", "commentId": "reply-1" }, "returnedText": "Different text.", "error": { "code": 3606, "message": "The original text differs." } }
 * ```
 */
export const updateCommentOutputSchema = z.discriminatedUnion('status', [
  z.discriminatedUnion('commentType', [
    z.strictObject({ ...updatedFields, ...commentPositionFields.topLevel }),
    z.strictObject({ ...updatedFields, ...commentPositionFields.reply }),
  ]),
  z.strictObject({
    ...commentFailureFields.notExecuted,
    requestedTarget: requestedCommentSchema,
    returnedText: z.null(),
  }),
  z.strictObject({
    ...commentFailureFields.failed,
    requestedTarget: requestedCommentSchema,
    returnedText: z.null(),
  }),
  z.strictObject({
    ...commentFailureFields.unconfirmed,
    requestedTarget: requestedCommentSchema,
    returnedText: z.string().nullable(),
  }),
])

/**
 * Public result of editing a parent or reply, narrowed by status.
 *
 * @useDeclaredType
 */
export type UpdateCommentResult = z.output<typeof updateCommentOutputSchema>
