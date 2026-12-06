import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

import {
  type CommentThreadTarget,
  parseCommentThreadRow,
  type PublicCommentThread,
} from './parseCommentThreadRow.ts'

/**
 * Validates the items array and the continuation token before parsing individual threads.
 *
 * @example
 * ```ts
 * commentThreadsPageSchema.parse({ items: [], nextPageToken: 'page-2' })
 * commentThreadsPageSchema.parse({ items: [] })
 * ```
 */
const commentThreadsPageSchema = z.object({
  items: z.array(z.unknown()),
  nextPageToken: z.string().min(1).nullish(),
})

/** Published parent comments in YouTube order and the token for the next API request. */
export interface CommentThreadsApiPage {
  readonly threads: readonly PublicCommentThread[]
  readonly nextPageToken: string | null
}

/**
 * Reads one page returned by commentThreads.list for the requested video or channel.
 *
 * @param data - Unvalidated YouTube response body.
 * @param target - Resolved video or channel used to request this page.
 * @returns The published rows and the next token, including on an empty page.
 * A null token marks the end. A malformed page or a row inconsistent with the target
 * returns error 3006 without a partial page.
 */
export const parseCommentThreadsResponse = (
  data: unknown,
  target: CommentThreadTarget,
): Result<CommentThreadsApiPage> => {
  const page = commentThreadsPageSchema.safeParse(data)
  if (!page.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(page.error) },
    })
  }

  const threads: PublicCommentThread[] = []
  for (const [index, item] of page.data.items.entries()) {
    const row = parseCommentThreadRow(item, target, index)
    if (!row.ok) {
      return row
    }
    if (row.data !== null) {
      threads.push(row.data)
    }
  }

  return success({ threads, nextPageToken: page.data.nextPageToken ?? null })
}
