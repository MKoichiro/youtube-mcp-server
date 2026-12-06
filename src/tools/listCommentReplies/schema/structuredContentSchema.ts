import { z } from 'zod'

import { commentRowOutputFields } from '#src/tools/commentPagination/commentRowOutputFields'

/**
 * One page of published replies to the requested parent comment, in YouTube response order.
 *
 * @example
 * ```json
 * {
 *   "parentCommentId": "parent-1",
 *   "replies": [
 *     {
 *       "commentId": "reply-1",
 *       "text": "Thanks!",
 *       "textOriginal": null,
 *       "imageUrl": null,
 *       "publishedAt": "2026-12-01T10:00:00Z",
 *       "updatedAt": null,
 *       "likeCount": 0,
 *       "viewerRating": "none",
 *       "authorDisplayName": "Alex",
 *       "authorChannelId": null,
 *       "authorChannelUrl": null,
 *       "videoChannelId": null
 *     }
 *   ],
 *   "nextCursor": null
 * }
 * ```
 *
 * @example
 * The page has no published replies and a later page is available.
 * ```json
 * { "parentCommentId": "parent-1", "replies": [], "nextCursor": "comment-replies-page-2" }
 * ```
 */
export const listCommentRepliesOutputSchema = z.strictObject({
  parentCommentId: z
    .string()
    .regex(/^\S+$/u)
    .describe('ID of the parent comment whose replies were requested.'),
  replies: z
    .array(
      z.strictObject({
        commentId: z.string().regex(/^\S+$/u).describe('ID of this reply.'),
        ...commentRowOutputFields,
      }),
    )
    .describe('Published replies on this page, in YouTube response order.'),
  nextCursor: z
    .string()
    .min(1)
    .nullable()
    .describe('Cursor for the next page, or null on the last page.'),
})

/**
 * A successful page returned by list-comment-replies.
 *
 * @useDeclaredType
 */
export type ListCommentRepliesPage = z.output<typeof listCommentRepliesOutputSchema>
