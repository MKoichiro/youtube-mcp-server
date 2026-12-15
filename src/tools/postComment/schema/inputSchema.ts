import { z } from 'zod'

import { commentTextSchema, commentWriteInputFields } from '#src/tools/commentWrite/inputFields'

/**
 * Accepts one new parent comment for a video.
 *
 * @example
 * ```json
 * {
 *   "video": "https://youtu.be/01234567890",
 *   "expectedActiveChannelId": "UC0123456789012345678901",
 *   "text": "Where is this bridge?"
 * }
 * ```
 */
export const postCommentInputSchema = z.strictObject({
  ...commentWriteInputFields,
  text: commentTextSchema,
})

/**
 * Validated arguments for posting a parent comment.
 *
 * @useDeclaredType
 */
export type PostCommentInput = z.output<typeof postCommentInputSchema>
