import { z } from 'zod'

import { commentRowOutputFields } from '#src/tools/commentPagination/commentRowOutputFields'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * One page of published parent comments, in YouTube response order.
 *
 * @example
 * ```json
 * {
 *   "threads": [
 *     {
 *       "threadId": "thread-2",
 *       "parentCommentId": "parent-1",
 *       "videoId": "01234567890",
 *       "totalReplyCount": 2,
 *       "text": "Hello",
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
 * The page has no published rows and a later page is available.
 * ```json
 * { "threads": [], "nextCursor": "comment-threads-page-2" }
 * ```
 */
export const listCommentThreadsOutputSchema = z.strictObject({
  threads: z
    .array(
      z.strictObject({
        threadId: z
          .string()
          .regex(/^\S+$/u)
          .describe('ID of the thread containing this parent comment and its replies.'),
        parentCommentId: z
          .string()
          .regex(/^\S+$/u)
          .describe('ID of the parent comment to pass to list-comment-replies.'),
        videoId: z
          .string()
          .regex(VIDEO_ID_REGEX)
          .describe('ID of the video the parent comment belongs to.'),
        totalReplyCount: z
          .int()
          .nonnegative()
          .nullable()
          .describe('Total replies to the parent comment at retrieval time, or null when unknown.'),
        ...commentRowOutputFields,
      }),
    )
    .describe('Published parent comments on this page, in YouTube response order.'),
  nextCursor: z
    .string()
    .min(1)
    .nullable()
    .describe('Cursor for the next page, or null on the last page.'),
})

/**
 * A successful page returned by list-comment-threads.
 *
 * @useDeclaredType
 */
export type ListCommentThreadsPage = z.output<typeof listCommentThreadsOutputSchema>
