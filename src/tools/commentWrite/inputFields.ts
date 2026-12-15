import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'

/**
 * Video reference and confirmed posting identity required for every comment write.
 *
 * @example
 * ```ts
 * commentWriteInputFields.video.parse('https://youtu.be/01234567890')
 * commentWriteInputFields.expectedActiveChannelId.parse('UC0123456789012345678901')
 * ```
 */
export const commentWriteInputFields = {
  video: z.string().describe('A YouTube video ID or supported video URL.'),
  expectedActiveChannelId: z
    .string()
    .regex(CHANNEL_ID_REGEX)
    .describe('The activeChannelId confirmed with the user. This does not switch channels.'),
}

/**
 * One opaque ID for a thread or comment. A comma would select multiple IDs.
 *
 * @example
 * ```ts
 * singleCommentIdSchema.parse('parent-1')
 * ```
 */
export const singleCommentIdSchema = z
  .string()
  .regex(/^[^\s,]+$/u, 'Provide one ID without whitespace or commas.')

/**
 * Thread containing the parent comment and any replies.
 *
 * @example
 * ```ts
 * threadIdSchema.parse('thread-2')
 * ```
 */
export const threadIdSchema = singleCommentIdSchema.describe(
  'The threadId of the thread containing the target comment.',
)

/**
 * Identifies the specific comment to edit or delete, including its position in the thread.
 *
 * @example
 * ```ts
 * commentTargetInputFields.threadId.parse('thread-2')
 * commentTargetInputFields.commentType.parse('reply')
 * commentTargetInputFields.commentId.parse('reply-1')
 * ```
 */
export const commentTargetInputFields = {
  threadId: threadIdSchema,
  commentType: z
    .enum(['topLevel', 'reply'])
    .describe('Whether the target is a parent comment or a reply.'),
  commentId: singleCommentIdSchema.describe(
    'ID of the target comment. Use parentCommentId for a parent or commentId for a reply.',
  ),
}

/**
 * Requires a non-whitespace character and preserves the exact text supplied for the write.
 *
 * @example
 * ```ts
 * commentTextSchema.parse('  Thank you!\n')
 * ```
 */
export const commentTextSchema = z
  .string()
  .regex(/\S/u, 'The comment must contain a non-whitespace character.')
  .describe('Full comment text, including all intended whitespace and line breaks.')
