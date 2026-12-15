import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { failure, type Result, success } from '#src/result/index'
import { fetchCommentById } from '#src/youtubeDataApi/comments/fetchCommentById'
import { fetchCommentThreadById } from '#src/youtubeDataApi/comments/fetchCommentThreadById'

import { checkCommentReply, checkCommentThread } from './checkCommentTarget.ts'
import {
  type CommentWriteRequest,
  normalizeCommentWrite,
  type NormalizedCommentWrite,
} from './normalizeCommentWrite.ts'

/** Verified request and original authorization to retain through the final selection check. */
export interface PreparedCommentWrite {
  readonly write: NormalizedCommentWrite
  readonly channel: ActiveChannelClient
  /** Verified parent for a new or existing reply, or null for a top-level comment. */
  readonly parentCommentId: string | null
}

/**
 * Verify the selected channel, target membership and applicable restrictions without writing.
 *
 * @param request - Operation chosen by the handler and validated input for that operation.
 * @param getActiveChannelClient - Checks the requested channel before obtaining write access.
 * @param signal - Cancels preparation, including any lookups.
 * @returns A promise resolving to the verified request and client, or the original error.
 * Only failures after video normalization include the requested identifiers as failure data.
 * @throws Rejects with the abort reason on cancellation or an unexpected dependency error.
 */
export const prepareCommentWrite = async (
  request: CommentWriteRequest,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<PreparedCommentWrite, NormalizedCommentWrite['requestedTarget']>> => {
  signal.throwIfAborted()
  const normalized = normalizeCommentWrite(request)
  if (!normalized.ok) {
    return normalized
  }
  const write = normalized.data
  const active = await getActiveChannelClient(
    'write',
    signal,
    write.requestedTarget.expectedActiveChannelId,
  )
  signal.throwIfAborted()
  if (!active.ok) {
    return failure(active.error, write.requestedTarget)
  }
  const channel = active.data
  if (write.operation === 'post') {
    return success({ write, channel, parentCommentId: null })
  }

  const thread = await fetchCommentThreadById(
    write.requestedTarget.threadId,
    channel.youtubeClient,
    signal,
  )
  signal.throwIfAborted()
  if (!thread.ok) {
    return failure(thread.error, write.requestedTarget)
  }
  const checked = checkCommentThread(write, thread.data, channel.channelId)
  if (!checked.ok) {
    return failure(checked.error, write.requestedTarget)
  }

  const { parentCommentId } = thread.data
  if (write.operation === 'reply') {
    return success({ write, channel, parentCommentId })
  }
  if (write.requestedTarget.commentType === 'topLevel') {
    return success({ write, channel, parentCommentId: null })
  }

  const reply = await fetchCommentById(
    write.requestedTarget.commentId,
    channel.youtubeClient,
    signal,
  )
  signal.throwIfAborted()
  if (!reply.ok) {
    return failure(reply.error, write.requestedTarget)
  }
  const verified = checkCommentReply(
    write.operation,
    reply.data,
    parentCommentId,
    channel.channelId,
  )
  if (!verified.ok) {
    return failure(verified.error, write.requestedTarget)
  }
  return success({ write, channel, parentCommentId })
}
