import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { resolveSearchCriteria } from '#src/searchConditions'
import type { SearchPageRequest } from '#src/youtubeDataApi/search/createSearchListParams'

import { DEFAULT_SEARCH_PAGE_SIZE, type SearchYoutubeInput } from './schema/inputSchema.ts'
import { decodeSearchCursor } from './searchCursorCodec.ts'

/** A first-page channel reference still needs resolution before sending the request. */
export interface ResolvedSearchPage {
  readonly request: SearchPageRequest
  readonly channel?: string
}

/**
 * Resolves the search locally before any channel lookup or search request.
 *
 * @param input - Validated first-page arguments or just the previous page's cursor.
 * @returns Page criteria and any channel reference still to resolve, error 2014 for missing or
 * conflicting criteria, or error 2015 if the continuation cannot be restored.
 */
export const resolveSearchPageRequest = (input: SearchYoutubeInput): Result<ResolvedSearchPage> => {
  if (input.cursor !== undefined) {
    const cursor = decodeSearchCursor(input.cursor)
    if (!cursor.ok) {
      return cursor
    }
    const { conditions, pageSize, pageToken } = cursor.data
    return success({ request: { conditions, pageSize, pageToken } })
  }

  const { types, channel, pageSize = DEFAULT_SEARCH_PAGE_SIZE, ...filters } = input
  if (types === undefined && channel === undefined && Object.keys(filters).length === 0) {
    return failure(EN.INPUT_INVALID_SEARCH_CONDITIONS, {
      params: { reason: 'Specify q, types, a filter or order to start a search.' },
    })
  }
  const targets = resolveSearchCriteria(filters, types)
  if ('reason' in targets) {
    return failure(EN.INPUT_INVALID_SEARCH_CONDITIONS, { params: { reason: targets.reason } })
  }

  return success({
    request: { conditions: { type: targets.type, ...filters }, pageSize },
    ...(channel === undefined ? {} : { channel }),
  })
}
