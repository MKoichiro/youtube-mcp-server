import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { type Result, success } from '#src/result/index'
import { encodeCommentCursor } from '#src/tools/commentPagination/commentCursorCodec'
import {
  checkCommentCursorViewer,
  resolveCommentRepliesPageRequest,
} from '#src/tools/commentPagination/resolveCommentPageRequest'
import { fetchCommentRepliesPage } from '#src/youtubeDataApi/comments/fetchCommentRepliesPage'

import type { ListCommentRepliesInput } from './schema/inputSchema.ts'
import type { ListCommentRepliesPage } from './schema/structuredContentSchema.ts'

/**
 * Reads one page of published replies to a parent comment.
 *
 * @param input - Validated parent comment ID with an optional page size, or a cursor alone.
 * @param getActiveChannelClient - Provides the viewing channel, its OAuth client, and the final
 * channel selection check.
 * @param signal - Cancels authorization, page retrieval, and the final selection check.
 * @returns A promise resolving to the parent ID, ordered replies, and the next cursor or null on
 * the last page. Cursor, authorization, retrieval, and selection failures are returned.
 * @throws Rejects with the abort reason if canceled or with an unexpected processing error.
 */
export const handleListCommentReplies = async (
  input: ListCommentRepliesInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListCommentRepliesPage>> => {
  signal.throwIfAborted()
  const resolved = resolveCommentRepliesPageRequest(input)
  if (!resolved.ok) {
    return resolved
  }

  const active = await getActiveChannelClient('readComments', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId: viewerChannelId, youtubeClient, confirmStillActive } = active.data
  const { request, cursorViewerChannelId } = resolved.data
  const viewer = checkCommentCursorViewer(cursorViewerChannelId, viewerChannelId)
  if (!viewer.ok) {
    return viewer
  }

  const page = await fetchCommentRepliesPage(request, youtubeClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }

  const { replies, nextPageToken } = page.data
  return success({
    parentCommentId: request.parentCommentId,
    replies: [...replies],
    nextCursor:
      nextPageToken === null
        ? null
        : encodeCommentCursor({
            ...request,
            version: 1,
            tool: 'list-comment-replies',
            viewerChannelId,
            pageToken: nextPageToken,
          }),
  })
}
