import { z } from 'zod'

import {
  commentTargetInputFields,
  commentWriteInputFields,
} from '#src/tools/commentWrite/inputFields'

/**
 * Accepts the identity of one parent comment or reply by the selected channel for deletion.
 *
 * @example
 * ```json
 * {
 *   "video": "01234567890",
 *   "threadId": "thread-2",
 *   "commentType": "topLevel",
 *   "commentId": "parent-1",
 *   "expectedActiveChannelId": "UC0123456789012345678901"
 * }
 * ```
 */
export const deleteCommentInputSchema = z.strictObject({
  ...commentWriteInputFields,
  ...commentTargetInputFields,
})

/**
 * Validated arguments for deleting a comment.
 *
 * @useDeclaredType
 */
export type DeleteCommentInput = z.output<typeof deleteCommentInputSchema>
