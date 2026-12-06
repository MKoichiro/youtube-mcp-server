import { z } from 'zod'

/** Default page size for the first page of parent comments or replies. */
export const DEFAULT_COMMENT_PAGE_SIZE = 20

/**
 * Fields shared by the comment listing tools.
 *
 * @example
 * ```ts
 * commentPaginationInputFields.pageSize.parse(100)
 * commentPaginationInputFields.cursor.parse('previous-page')
 * ```
 */
export const commentPaginationInputFields = {
  pageSize: z
    .int()
    .min(1)
    .max(100)
    .describe(`First page only. Maximum comments to return. Default: ${DEFAULT_COMMENT_PAGE_SIZE}.`)
    .exactOptional(),
  cursor: z
    .string()
    .min(1)
    .describe('The nextCursor from the previous page of this tool, passed unchanged.')
    .exactOptional(),
}
