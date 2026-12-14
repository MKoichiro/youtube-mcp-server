import type { youtube_v3 } from '@googleapis/youtube'

import { type SearchConditions, searchFiltersSchema } from '#src/searchConditions'

/** One search page after any channel reference has been resolved to its ID. */
export interface SearchPageRequest {
  readonly conditions: SearchConditions
  readonly pageSize: number
  readonly pageToken?: string
}

const filterNames = searchFiltersSchema.keyof().options

/**
 * Builds the SDK arguments for a page of public search results.
 *
 * @param request - Resolved criteria, requested size and, for a continuation, the page token.
 * @returns Only the public search parameters and the fixed snippet part. Omitted filters stay absent.
 */
export const createSearchListParams = ({
  conditions,
  pageSize,
  pageToken,
}: SearchPageRequest): youtube_v3.Params$Resource$Search$List => {
  const params: youtube_v3.Params$Resource$Search$List = {
    part: ['snippet'],
    type: [...conditions.type],
    maxResults: pageSize,
  }

  for (const name of filterNames) {
    const value = conditions[name]
    if (value !== undefined) {
      params[name] = value
    }
  }
  if (conditions.channelId !== undefined) {
    params.channelId = conditions.channelId
  }
  if (pageToken !== undefined) {
    params.pageToken = pageToken
  }
  return params
}
