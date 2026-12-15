import { z } from 'zod'

import {
  commentFailureFields,
  commentPositionFields,
  createdCommentFields,
  requestedVideoSchema,
} from '#src/tools/commentWrite/outputFields'

/**
 * A new parent comment carries its own ID and the new thread ID.
 *
 * @example
 * ```json
 * { "status": "posted", "videoId": "01234567890", "threadId": "thread-2", "commentType": "topLevel", "commentId": "parent-1", "parentCommentId": null, "authorChannelId": null, "moderationStatus": "published", "error": null }
 * ```
 */
const postedFields = {
  status: z.literal('posted'),
  ...createdCommentFields,
  ...commentPositionFields.topLevel,
}

/**
 * Only a confirmed post with different original text returns a string in returnedText.
 *
 * @example
 * ```json
 * { "status": "posted", "videoId": "01234567890", "threadId": "thread-2", "commentType": "topLevel", "commentId": "parent-1", "parentCommentId": null, "authorChannelId": null, "moderationStatus": "published", "textMatches": true, "returnedText": null, "error": null }
 * ```
 *
 * @example
 * ```json
 * { "status": "failed", "requestedTarget": { "videoId": "01234567890", "expectedActiveChannelId": "UC0123456789012345678901" }, "returnedText": null, "error": { "code": 3013, "message": "Comments are disabled." } }
 * ```
 */
export const postCommentOutputSchema = z.discriminatedUnion('status', [
  z.discriminatedUnion('textMatches', [
    z.strictObject({
      ...postedFields,
      textMatches: z.literal(true).nullable(),
      returnedText: z.null(),
    }),
    z.strictObject({ ...postedFields, textMatches: z.literal(false), returnedText: z.string() }),
  ]),
  z.strictObject({
    ...commentFailureFields.notExecuted,
    requestedTarget: requestedVideoSchema,
    returnedText: z.null(),
  }),
  z.strictObject({
    ...commentFailureFields.failed,
    requestedTarget: requestedVideoSchema,
    returnedText: z.null(),
  }),
  z.strictObject({
    ...commentFailureFields.unconfirmed,
    requestedTarget: requestedVideoSchema,
    returnedText: z.null(),
  }),
])

/**
 * Public result of posting a parent comment, narrowed by status.
 *
 * @useDeclaredType
 */
export type PostCommentResult = z.output<typeof postCommentOutputSchema>
