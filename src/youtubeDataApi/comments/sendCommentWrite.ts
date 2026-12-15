import type { PreparedCommentWrite } from '#src/commentWrite'
import type { AppError } from '#src/errors/index'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import {
  classifyCommentWriteResponse,
  type CommentWriteResponse,
} from './classifyCommentWriteResponse.ts'

/** A failed final check prevents dispatch. Otherwise the response describes a single attempt. */
export type CommentWriteOutcome =
  { readonly status: 'notExecuted'; readonly error: AppError } | CommentWriteResponse

/**
 * Rechecks the selected channel immediately before sending one verified comment write.
 * Keeps the original OAuth client and passes the user's text without normalization.
 *
 * @param prepared - Verified request, parent relationship and original authorized client.
 * @param signal - Cancels the operation, including the request and response-body read.
 * @returns A promise resolving to a failed selection check or the outcome of one SDK request.
 * @throws Rejects with the caller's abort reason on cancellation or an unexpected setup error.
 */
export const sendCommentWrite = async (
  prepared: PreparedCommentWrite,
  signal: AbortSignal,
): Promise<CommentWriteOutcome> => {
  const { write, channel } = prepared
  const { youtubeClient } = channel
  signal.throwIfAborted()
  const confirmed = await channel.confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return { status: 'notExecuted', error: confirmed.error }
  }

  const response = await sendYoutubeApiRequest((options) => {
    const writeOptions = { ...options, redirect: 'error' as const }
    switch (write.operation) {
      case 'post':
        return youtubeClient.commentThreads.insert(
          {
            part: ['snippet'],
            requestBody: {
              snippet: {
                videoId: write.requestedTarget.videoId,
                topLevelComment: { snippet: { textOriginal: write.text } },
              },
            },
          },
          writeOptions,
        )
      case 'reply':
        return youtubeClient.comments.insert(
          {
            part: ['snippet'],
            requestBody: {
              snippet: {
                parentId: write.requestedTarget.parentCommentId,
                textOriginal: write.text,
              },
            },
          },
          writeOptions,
        )
      case 'update':
        return youtubeClient.comments.update(
          {
            part: ['snippet'],
            requestBody: {
              id: write.requestedTarget.commentId,
              snippet: { textOriginal: write.text },
            },
          },
          writeOptions,
        )
      case 'delete':
        return youtubeClient.comments.delete({ id: write.requestedTarget.commentId }, writeOptions)
    }
  }, signal)
  signal.throwIfAborted()
  return classifyCommentWriteResponse(prepared, response)
}
