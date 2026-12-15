import { z } from 'zod'

import {
  commentTargetInputFields,
  commentTextSchema,
  commentWriteInputFields,
} from '#src/tools/commentWrite/inputFields'

/**
 * Accepts the full replacement text for one parent comment or reply by the selected channel.
 *
 * @example
 * ```json
 * {
 *   "video": "01234567890",
 *   "threadId": "thread-2",
 *   "commentType": "reply",
 *   "commentId": "reply-1",
 *   "expectedActiveChannelId": "UC0123456789012345678901",
 *   "text": "The bridge is in western Kyoto."
 * }
 * ```
 */
export const updateCommentInputSchema = z.strictObject({
  ...commentWriteInputFields,
  ...commentTargetInputFields,
  text: commentTextSchema,
})

/**
 * Validated arguments for editing a comment.
 *
 * @useDeclaredType
 */
export type UpdateCommentInput = z.output<typeof updateCommentInputSchema>
