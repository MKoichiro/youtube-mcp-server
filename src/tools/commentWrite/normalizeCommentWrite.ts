import type { NormalizedCommentWrite } from '#src/commentWrite'
import { type Result, success } from '#src/result/index'
import type { DeleteCommentInput } from '#src/tools/deleteComment/schema/inputSchema'
import type { PostCommentInput } from '#src/tools/postComment/schema/inputSchema'
import type { ReplyToCommentInput } from '#src/tools/replyToComment/schema/inputSchema'
import type { UpdateCommentInput } from '#src/tools/updateComment/schema/inputSchema'
import { normalizeVideoId } from '#src/videoId'

/** The handler supplies the operation. Only the input comes from the client. */
export type CommentWriteRequest =
  | { readonly operation: 'post'; readonly input: PostCommentInput }
  | { readonly operation: 'reply'; readonly input: ReplyToCommentInput }
  | { readonly operation: 'update'; readonly input: UpdateCommentInput }
  | { readonly operation: 'delete'; readonly input: DeleteCommentInput }

/**
 * Normalize the video and select only the identifiers supplied for the requested operation.
 *
 * @param request - Operation and its validated tool arguments.
 * @returns The normalized request with the original text where applicable, or a video
 * input error without a target if the reference could not be normalized.
 */
export const normalizeCommentWrite = (
  request: CommentWriteRequest,
): Result<NormalizedCommentWrite> => {
  const video = normalizeVideoId(request.input.video)
  if (!video.ok) {
    return video
  }
  const target = {
    videoId: video.data,
    expectedActiveChannelId: request.input.expectedActiveChannelId,
  }
  switch (request.operation) {
    case 'post':
      return success({
        operation: request.operation,
        requestedTarget: target,
        text: request.input.text,
      })
    case 'reply': {
      const { threadId, parentCommentId, text } = request.input
      return success({
        operation: request.operation,
        requestedTarget: { ...target, threadId, parentCommentId },
        text,
      })
    }
    case 'update':
    case 'delete': {
      const { threadId, commentType, commentId } = request.input
      const requestedTarget = { ...target, threadId, commentType, commentId }
      return request.operation === 'update'
        ? success({ operation: request.operation, requestedTarget, text: request.input.text })
        : success({ operation: request.operation, requestedTarget })
    }
  }
}
