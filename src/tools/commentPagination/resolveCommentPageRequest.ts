import { normalizeChannelReference } from '#src/channelReference'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { ListCommentRepliesInput } from '#src/tools/listCommentReplies/schema/inputSchema'
import type { ListCommentThreadsInput } from '#src/tools/listCommentThreads/schema/inputSchema'
import { normalizeVideoId } from '#src/videoId'
import type {
  CommentRepliesPageRequest,
  CommentThreadsPageRequest,
} from '#src/youtubeDataApi/comments/createCommentListParams'

import { decodeCommentCursor } from './commentCursorCodec.ts'
import { DEFAULT_COMMENT_PAGE_SIZE } from './inputFields.ts'

/** A first-page handle still needs a channel ID lookup with the selected OAuth client. */
type ThreadsRequest =
  | CommentThreadsPageRequest
  | {
      readonly kind: 'handle'
      readonly handle: string
      readonly order: 'time'
      readonly pageSize: number
    }

/** Page conditions prepared locally, with the saved viewer ID only on continuations. */
export interface ResolvedCommentPage<Request> {
  readonly request: Request
  readonly cursorViewerChannelId?: string
}

/**
 * Prepares one page of parent comments before channel authorization.
 *
 * @param input - Validated video or channel reference with first-page options, or a cursor alone.
 * @returns Page conditions and any saved viewer ID. A first-page handle still needs an OAuth lookup.
 * Invalid references keep their normalization error. An invalid or wrong-tool cursor returns 2010.
 */
export const resolveCommentThreadsPageRequest = (
  input: ListCommentThreadsInput,
): Result<ResolvedCommentPage<ThreadsRequest>> => {
  if (input.cursor !== undefined) {
    const cursor = decodeCommentCursor(input.cursor)
    if (cursor?.tool !== 'list-comment-threads') {
      return failure(EN.INPUT_INVALID_COMMENT_CURSOR)
    }
    const page = { pageSize: cursor.pageSize, pageToken: cursor.pageToken }
    const request: CommentThreadsPageRequest =
      cursor.kind === 'video'
        ? { ...page, kind: 'video', videoId: cursor.videoId, order: cursor.order }
        : { ...page, kind: 'channel', channelId: cursor.channelId, order: cursor.order }
    return success({ request, cursorViewerChannelId: cursor.viewerChannelId })
  }

  const pageSize = input.pageSize ?? DEFAULT_COMMENT_PAGE_SIZE
  if (input.video !== undefined) {
    const videoId = normalizeVideoId(input.video)
    if (!videoId.ok) {
      return videoId
    }
    return success({
      request: { kind: 'video', videoId: videoId.data, order: input.order ?? 'time', pageSize },
    })
  }

  const reference = normalizeChannelReference(input.channel)
  if (!reference.ok) {
    return reference
  }
  if (reference.data.kind === 'handle') {
    return success({
      request: { kind: 'handle', handle: reference.data.handle, order: 'time', pageSize },
    })
  }
  return success({
    request: { kind: 'channel', channelId: reference.data.channelId, order: 'time', pageSize },
  })
}

/**
 * Prepares one page of replies before channel authorization.
 *
 * @param input - Validated parent comment ID with an optional page size, or a cursor alone.
 * @returns The parent comment ID, page size, and, on continuations, the token and saved viewer ID.
 * An invalid or wrong-tool cursor returns error 2010.
 */
export const resolveCommentRepliesPageRequest = (
  input: ListCommentRepliesInput,
): Result<ResolvedCommentPage<CommentRepliesPageRequest>> => {
  if (input.cursor === undefined) {
    return success({
      request: {
        parentCommentId: input.parentCommentId,
        pageSize: input.pageSize ?? DEFAULT_COMMENT_PAGE_SIZE,
      },
    })
  }
  const cursor = decodeCommentCursor(input.cursor)
  if (cursor?.tool !== 'list-comment-replies') {
    return failure(EN.INPUT_INVALID_COMMENT_CURSOR)
  }
  return success({
    request: {
      parentCommentId: cursor.parentCommentId,
      pageSize: cursor.pageSize,
      pageToken: cursor.pageToken,
    },
    cursorViewerChannelId: cursor.viewerChannelId,
  })
}

/**
 * Checks the saved viewer after authorization and before retrieving the page.
 *
 * @param cursorViewerChannelId - Viewer saved in the cursor, or undefined for the first page.
 * @param activeChannelId - Channel selected for this request.
 * @returns Success without a value for the first page or a matching viewer, or error 2010 on mismatch.
 */
export const checkCommentCursorViewer = (
  cursorViewerChannelId: string | undefined,
  activeChannelId: string,
): Result<void> =>
  cursorViewerChannelId === undefined || cursorViewerChannelId === activeChannelId
    ? success(undefined)
    : failure(EN.INPUT_INVALID_COMMENT_CURSOR)
