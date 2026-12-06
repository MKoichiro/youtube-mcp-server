import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import {
  type CommentRepliesPageRequest,
  createCommentRepliesListParams,
} from './createCommentListParams.ts'
import {
  type CommentRepliesApiPage,
  parseCommentRepliesResponse,
} from './parseCommentRepliesResponse.ts'

/**
 * Fetches one page of replies and returns the published replies for the requested parent.
 *
 * @param request - Parent comment ID, page size and optional YouTube continuation token.
 * @param youtubeClient - OAuth client for the selected viewing channel.
 * @param signal - Cancels the request and response-body read.
 * @returns A promise resolving to the verified replies and next token (null on the last page),
 * or a retrieval or response validation failure.
 * @throws Rejects with the abort reason on cancellation.
 */
export const fetchCommentRepliesPage = async (
  request: CommentRepliesPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<CommentRepliesApiPage>> => {
  const params = createCommentRepliesListParams(request)
  const response = await requestYoutubeApi(
    (options) => youtubeClient.comments.list(params, { ...options, redirect: 'error' }),
    signal,
    {
      method: 'comments.list',
      authMethod: 'oauth',
      hasPageToken: params.pageToken !== undefined,
    },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parseCommentRepliesResponse(response.data, request.parentCommentId)
}
