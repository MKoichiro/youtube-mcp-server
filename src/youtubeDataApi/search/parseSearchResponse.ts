import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'

import { searchResultSchema } from './searchResultSchema.ts'

/**
 * Preserves the API's result order and counts. Only the token determines whether another page exists.
 *
 * @example
 * ```ts
 * searchResponseSchema.parse({ items: [], nextPageToken: 'page-2' })
 * searchResponseSchema.parse({ items: [], regionCode: 'JP', pageInfo: { totalResults: 0 } })
 * ```
 */
const searchResponseSchema = z
  .object({
    items: z.array(searchResultSchema),
    regionCode: z.string().nullable().default(null),
    pageInfo: z
      .object({
        totalResults: z.int().nonnegative().nullish(),
        resultsPerPage: z.int().nonnegative().nullish(),
      })
      .nullish(),
    nextPageToken: z.string().min(1).nullable().default(null),
  })
  .transform(({ items, regionCode, pageInfo, nextPageToken }) => ({
    items,
    regionCode,
    pageInfo: {
      totalResults: pageInfo?.totalResults ?? null,
      resultsPerPage: pageInfo?.resultsPerPage ?? null,
    },
    nextPageToken,
  }))

/**
 * Verified search results and the raw continuation token, or null on the final page.
 *
 * @useDeclaredType
 */
export type SearchApiPage = z.output<typeof searchResponseSchema>

/**
 * Validates one complete search.list response before returning any results.
 *
 * @param data - Unvalidated JSON from the successful API request.
 * @returns The verified page, or error 3006 if the page or even one candidate is malformed.
 */
export const parseSearchResponse = (data: unknown): Result<SearchApiPage> => {
  const parsed = searchResponseSchema.safeParse(data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }
  return success(parsed.data)
}
