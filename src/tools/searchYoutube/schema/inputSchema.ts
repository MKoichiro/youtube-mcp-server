import { z } from 'zod'

import { searchFiltersSchema, searchTypesSchema } from '#src/searchConditions'

/** Number of candidates to request when the first page omits pageSize. */
export const DEFAULT_SEARCH_PAGE_SIZE = 50

/**
 * First-page arguments before resolving the target types and the channel reference.
 *
 * @example
 * ```json
 * { "q": "Kyoto", "videoCaption": "closedCaption", "pageSize": 10 }
 * ```
 */
export const firstSearchPageInputSchema = z.strictObject({
  ...searchFiltersSchema.shape,
  types: searchTypesSchema
    .describe('Resource types. Defaults to all three unless a filter requires videos or channels.')
    .exactOptional(),
  channel: z.string().describe('Publishing channel ID, channel URL or @handle.').exactOptional(),
  pageSize: z
    .int()
    .min(1)
    .max(50)
    .describe(`Maximum results per page. First page only. Defaults to ${DEFAULT_SEARCH_PAGE_SIZE}.`)
    .exactOptional(),
})

/** A first-page search never carries a cursor. */
export type FirstSearchPageInput = z.output<typeof firstSearchPageInputSchema> & {
  readonly cursor?: never
}

/** A continuation cannot change any first-page argument, including pageSize. */
export type SearchYoutubeInput =
  | FirstSearchPageInput
  | ({ readonly cursor: string } & {
      readonly [K in keyof typeof firstSearchPageInputSchema.shape]?: never
    })

/**
 * Accepts the initial public search arguments or a continuation cursor alone.
 * Missing search criteria, blank queries and incompatible filters are checked after parsing.
 *
 * @example
 * ```json
 * { "order": "date" }
 * ```
 *
 * @example
 * ```json
 * { "cursor": "previous-search-cursor" }
 * ```
 */
export const searchYoutubeInputSchema = firstSearchPageInputSchema
  .extend({
    cursor: z
      .string()
      .describe('Pass only the nextCursor from the previous search page.')
      .exactOptional(),
  })
  .refine(
    (input): input is SearchYoutubeInput =>
      input.cursor === undefined || Object.keys(input).length === 1,
    { error: 'Pass cursor alone to continue a search.' },
  )
  .meta({
    if: { required: ['cursor'] },
    then: { maxProperties: 1 },
  })
