import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

import { commentSnippetSchema, type PublicCommentAttributes } from './commentSnippetSchema.ts'

/** Published reply identified by its own YouTube comment ID. */
export interface PublicCommentReply extends PublicCommentAttributes {
  readonly commentId: string
}

/**
 * Reads the reply's moderation status and shared public attributes.
 *
 * @example
 * ```ts
 * replyCommentSchema.parse({ snippet: { moderationStatus: 'heldForReview' } })
 * ```
 */
const replyCommentSchema = z.object({ snippet: commentSnippetSchema })

/**
 * Reads the reply ID and the ID of the parent to which it belongs.
 *
 * @example
 * ```ts
 * publishedReplyIdsSchema.parse({ id: 'reply-1', snippet: { parentId: 'parent-1' } })
 * ```
 */
const publishedReplyIdsSchema = z.object({
  id: z.string().regex(/^\S+$/u),
  snippet: z.object({ parentId: z.string().regex(/^\S+$/u) }),
})

/**
 * Reads one item returned by comments.list for the requested parent comment.
 *
 * @param item - Unvalidated reply from the response.
 * @param parentCommentId - Parent ID used to request the page.
 * @param index - Zero-based index in the response items array, used in validation details.
 * @returns The published reply, null for an excluded row, or error 3006 for a malformed
 * row or a reply belonging to another parent.
 */
export const parseCommentReplyRow = (
  item: unknown,
  parentCommentId: string,
  index: number,
): Result<PublicCommentReply | null> => {
  const comment = replyCommentSchema.safeParse(item)
  if (!comment.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(comment.error, ['items', index]) },
    })
  }
  const attributes = comment.data.snippet
  if (attributes === null) {
    return success(null)
  }

  const ids = publishedReplyIdsSchema.safeParse(item)
  if (!ids.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(ids.error, ['items', index]) },
    })
  }
  if (ids.data.snippet.parentId !== parentCommentId) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID)
  }
  return success({ ...attributes, commentId: ids.data.id })
}
