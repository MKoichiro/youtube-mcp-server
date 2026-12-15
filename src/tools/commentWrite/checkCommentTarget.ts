import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import type { CommentById } from '#src/youtubeDataApi/comments/fetchCommentById'
import type { CommentThreadById } from '#src/youtubeDataApi/comments/fetchCommentThreadById'

import type { NormalizedCommentWrite } from './normalizeCommentWrite.ts'

const REPLY_MISMATCH = 'Check that commentId is a reply to the top-level comment of this thread'

/**
 * Check only the comment being edited or deleted, independent of its visibility.
 *
 * @param operation - Change requested for this comment.
 * @param comment - The parent or reply being changed.
 * @param channelId - Channel authorized for the write.
 * @returns Success without a value, or a failure for an unknown or different author or an
 * attachment on the edit target. Attachments do not prevent deletion.
 */
const checkCommentChange = (
  operation: 'update' | 'delete',
  comment: CommentThreadById | CommentById,
  channelId: string,
): Result<void> => {
  if (comment.authorChannelId === null) {
    return failure(EN.COMMENT_AUTHOR_UNKNOWN)
  }
  if (comment.authorChannelId !== channelId) {
    return failure(EN.COMMENT_NOT_OWNED)
  }
  if (operation === 'update' && comment.imageUrl) {
    return failure(EN.COMMENT_ATTACHMENT_EDIT_UNSUPPORTED)
  }
  return success(undefined)
}

/**
 * Check the thread returned for the exact thread ID before looking up any individual reply.
 *
 * @param write - Normalized reply, edit or deletion request.
 * @param thread - Thread and parent verified by the ID lookup.
 * @param channelId - Channel authorized for the write.
 * @returns Success without a value when the thread permits the next step, or a target,
 * ownership, attachment or reply restriction error. Reply changes still need a second lookup.
 */
export const checkCommentThread = (
  write: Exclude<NormalizedCommentWrite, { operation: 'post' }>,
  thread: CommentThreadById,
  channelId: string,
): Result<void> => {
  if (thread.videoId !== write.requestedTarget.videoId) {
    return failure(EN.COMMENT_TARGET_MISMATCH, {
      params: { reason: 'Check that threadId belongs to the specified video' },
    })
  }
  if (write.operation === 'reply') {
    if (write.requestedTarget.parentCommentId !== thread.parentCommentId) {
      return failure(EN.COMMENT_TARGET_MISMATCH, {
        params: { reason: 'Use the top-level comment of this thread as parentCommentId' },
      })
    }
    return thread.canReply === false ? failure(EN.COMMENT_REPLY_DISABLED) : success(undefined)
  }

  const { commentType, commentId } = write.requestedTarget
  if (commentType === 'topLevel') {
    if (commentId !== thread.parentCommentId) {
      return failure(EN.COMMENT_TARGET_MISMATCH, {
        params: { reason: 'Check that commentId is the top-level comment of this thread' },
      })
    }
    return checkCommentChange(write.operation, thread, channelId)
  }
  if (commentId === thread.parentCommentId) {
    return failure(EN.COMMENT_TARGET_MISMATCH, { params: { reason: REPLY_MISMATCH } })
  }
  return success(undefined)
}

/**
 * Verify a reply's membership through the parent already matched to the requested video.
 *
 * @param operation - Change requested for the reply.
 * @param reply - Comment returned for the exact requested ID.
 * @param parentCommentId - Parent ID obtained from the verified thread.
 * @param channelId - Channel authorized for the write.
 * @returns Success without a value or a membership, ownership or attachment failure.
 */
export const checkCommentReply = (
  operation: 'update' | 'delete',
  reply: CommentById,
  parentCommentId: string,
  channelId: string,
): Result<void> => {
  if (reply.parentId !== parentCommentId) {
    return failure(EN.COMMENT_TARGET_MISMATCH, { params: { reason: REPLY_MISMATCH } })
  }
  return checkCommentChange(operation, reply, channelId)
}
