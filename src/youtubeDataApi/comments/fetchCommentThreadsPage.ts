import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import {
  type CommentThreadsPageRequest,
  createCommentThreadsListParams,
} from './createCommentListParams.ts'
import {
  type CommentThreadsApiPage,
  parseCommentThreadsResponse,
} from './parseCommentThreadsResponse.ts'

/**
 * Fetches one page of published parent comments for a video or channel.
 *
 * @param request - Resolved listing conditions and optional YouTube continuation token.
 * @param youtubeClient - OAuth client for the selected viewing channel.
 * @param signal - Cancels the request and response-body read.
 * @returns A promise resolving to the verified page and next token (null on the last page),
 * or a retrieval or response validation failure.
 * @throws Rejects with the abort reason on cancellation.
 */
export const fetchCommentThreadsPage = async (
  request: CommentThreadsPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<CommentThreadsApiPage>> => {
  const params = createCommentThreadsListParams(request)
  const response = await requestYoutubeApi(
    (options) => youtubeClient.commentThreads.list(params, { ...options, redirect: 'error' }),
    signal,
    {
      method: 'commentThreads.list',
      authMethod: 'oauth',
      target: request.kind,
      hasPageToken: params.pageToken !== undefined,
    },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parseCommentThreadsResponse(response.data, request)
}
