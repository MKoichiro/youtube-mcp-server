import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

import { parseCommentReplyRow, type PublicCommentReply } from './parseCommentReplyRow.ts'

/**
 * Validates the items array and continuation token before reading individual replies.
 *
 * @example
 * ```ts
 * commentRepliesPageSchema.parse({ items: [], nextPageToken: 'page-2' })
 * commentRepliesPageSchema.parse({ items: [] })
 * ```
 */
const commentRepliesPageSchema = z.object({
  items: z.array(z.unknown()),
  nextPageToken: z.string().min(1).nullish(),
})

/** Published replies in YouTube order and the token for the next API request. */
export interface CommentRepliesApiPage {
  readonly replies: readonly PublicCommentReply[]
  readonly nextPageToken: string | null
}

/**
 * Reads one page returned by comments.list for the requested parent comment.
 *
 * @param data - Unvalidated YouTube response body.
 * @param parentCommentId - Parent ID used to request this page.
 * @returns The published replies and the next token, including on an empty page.
 * A null token marks the end. A malformed page or a reply belonging to another
 * parent returns error 3006 without a partial page.
 */
export const parseCommentRepliesResponse = (
  data: unknown,
  parentCommentId: string,
): Result<CommentRepliesApiPage> => {
  const page = commentRepliesPageSchema.safeParse(data)
  if (!page.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(page.error) },
    })
  }

  const replies: PublicCommentReply[] = []
  for (const [index, item] of page.data.items.entries()) {
    const row = parseCommentReplyRow(item, parentCommentId, index)
    if (!row.ok) {
      return row
    }
    if (row.data !== null) {
      replies.push(row.data)
    }
  }

  return success({ replies, nextPageToken: page.data.nextPageToken ?? null })
}
