import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { createSearchListParams, type SearchPageRequest } from './createSearchListParams.ts'
import { parseSearchResponse, type SearchApiPage } from './parseSearchResponse.ts'

/**
 * Fetches and validates one page of public YouTube search results.
 *
 * @param request - Resolved search conditions, page size and optional continuation token.
 * @param youtubeClient - Server API-key client used for both initial and subsequent searches.
 * @param signal - Cancels the request and the response body read.
 * @returns A promise resolving to the verified page with its next token (null on the last page),
 * or a retrieval or response validation failure.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchSearchPage = async (
  request: SearchPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<SearchApiPage>> => {
  const params = createSearchListParams(request)
  const response = await requestYoutubeApi(
    (options) => youtubeClient.search.list(params, { ...options, redirect: 'error' }),
    signal,
    {
      method: 'search.list',
      authMethod: 'api-key',
      hasPageToken: params.pageToken !== undefined,
    },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parseSearchResponse(response.data)
}
