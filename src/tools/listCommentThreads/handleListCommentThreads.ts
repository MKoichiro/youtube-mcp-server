import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { type Result, success } from '#src/result/index'
import { encodeCommentCursor } from '#src/tools/commentPagination/commentCursorCodec'
import {
  checkCommentCursorViewer,
  resolveCommentThreadsPageRequest,
} from '#src/tools/commentPagination/resolveCommentPageRequest'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import { fetchCommentThreadsPage } from '#src/youtubeDataApi/comments/fetchCommentThreadsPage'

import type { ListCommentThreadsInput } from './schema/inputSchema.ts'
import type { ListCommentThreadsPage } from './schema/structuredContentSchema.ts'

/**
 * Reads one page of published parent comments for a video or channel.
 *
 * @param input - Validated video or channel reference with first-page options, or a cursor alone.
 * @param getActiveChannelClient - Provides the viewing channel, its OAuth client, and the final
 * channel selection check.
 * @param signal - Cancels authorization, handle lookup, page retrieval, and the final check.
 * @returns A promise resolving to a page of ordered parent comments. Its nextCursor is null on the
 * last page. Input, authorization, lookup, retrieval, and selection failures are returned.
 * @throws Rejects with the abort reason if canceled or with an unexpected processing error.
 */
export const handleListCommentThreads = async (
  input: ListCommentThreadsInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListCommentThreadsPage>> => {
  signal.throwIfAborted()
  const resolved = resolveCommentThreadsPageRequest(input)
  if (!resolved.ok) {
    return resolved
  }

  const active = await getActiveChannelClient('readComments', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId: viewerChannelId, youtubeClient, confirmStillActive } = active.data
  const viewer = checkCommentCursorViewer(resolved.data.cursorViewerChannelId, viewerChannelId)
  if (!viewer.ok) {
    return viewer
  }

  let request = resolved.data.request
  if (request.kind === 'handle') {
    const channelId = await fetchChannelIdForHandle(request.handle, youtubeClient, 'oauth', signal)
    signal.throwIfAborted()
    if (!channelId.ok) {
      return channelId
    }
    request = {
      kind: 'channel',
      channelId: channelId.data,
      order: request.order,
      pageSize: request.pageSize,
    }
  }

  const page = await fetchCommentThreadsPage(request, youtubeClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }

  const { threads, nextPageToken } = page.data
  return success({
    threads: [...threads],
    nextCursor:
      nextPageToken === null
        ? null
        : encodeCommentCursor({
            ...request,
            version: 1,
            tool: 'list-comment-threads',
            viewerChannelId,
            pageToken: nextPageToken,
          }),
  })
}
