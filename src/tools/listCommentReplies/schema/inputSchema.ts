import { z } from 'zod'

import { commentPaginationInputFields } from '#src/tools/commentPagination/inputFields'

/** First page of replies to one parent comment, or its continuation. */
export type ListCommentRepliesInput =
  | { readonly parentCommentId: string; readonly pageSize?: number; readonly cursor?: never }
  | { readonly cursor: string; readonly parentCommentId?: never; readonly pageSize?: never }

/**
 * Accepts a parent comment ID for the first page, or a cursor alone to continue.
 *
 * @example
 * ```ts
 * listCommentRepliesInputSchema.parse({ parentCommentId: 'parent-1', pageSize: 10 })
 * listCommentRepliesInputSchema.parse({ cursor: 'previous-page' })
 * ```
 */
export const listCommentRepliesInputSchema = z
  .strictObject({
    parentCommentId: z
      .string()
      .regex(/^\S+$/u)
      .describe('The parentCommentId returned by list-comment-threads.')
      .exactOptional(),
    ...commentPaginationInputFields,
  })
  .refine(
    (input): input is ListCommentRepliesInput =>
      input.cursor === undefined
        ? input.parentCommentId !== undefined
        : input.parentCommentId === undefined && input.pageSize === undefined,
    { error: 'Pass parentCommentId with optional pageSize, or pass cursor alone.' },
  )
  .meta({
    if: { required: ['cursor'] },
    then: { maxProperties: 1 },
    else: { required: ['parentCommentId'] },
  })
