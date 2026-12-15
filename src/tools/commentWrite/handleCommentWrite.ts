import type { z } from 'zod'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { NormalizedCommentWrite } from '#src/commentWrite'
import { failure, type Result, success } from '#src/result/index'
import {
  type CommentWriteOutcome,
  sendCommentWrite,
} from '#src/youtubeDataApi/comments/sendCommentWrite'

import type { CommentWriteRequest } from './normalizeCommentWrite.ts'
import { prepareCommentWrite } from './prepareCommentWrite.ts'

/**
 * Runs the shared preparation, dispatch and public result validation for one comment write.
 *
 * @typeParam Output - Public result of the specific tool, including its unsuccessful outcomes.
 * @param request - Fixed operation and validated tool input.
 * @param outputSchema - Schema that verifies the permitted fields for this tool and status.
 * @param getActiveChannelClient - Obtains write access for the requested posting identity.
 * @param signal - Cancels preparation and the write.
 * @returns A promise resolving to the public result and, on failure, the original error.
 * Only an invalid video reference lacks a normalized target and therefore a result body.
 * @throws Rejects on cancellation, unexpected dependency errors or an invalid internal result.
 */
export const handleCommentWrite = async <Output>(
  request: CommentWriteRequest,
  outputSchema: z.ZodType<Output>,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<Output, Output>> => {
  /**
   * @param requestedTarget - Requested IDs only, without submitted text or created IDs.
   * @param outcome - Reason for stopping, rejection or lack of confirmation.
   * @returns A failure retaining the internal error alongside its validated public representation.
   */
  const failWrite = (
    requestedTarget: NormalizedCommentWrite['requestedTarget'],
    outcome: Extract<CommentWriteOutcome, { error: unknown }>,
  ) => {
    const { status, error } = outcome
    const returnedText = status === 'unconfirmed' ? outcome.returnedText : null
    return failure(
      error,
      outputSchema.parse({
        status,
        requestedTarget,
        ...(request.operation === 'delete' ? {} : { returnedText }),
        error: { code: error.code, message: error.message },
      }),
    )
  }

  const prepared = await prepareCommentWrite(request, getActiveChannelClient, signal)
  signal.throwIfAborted()
  if (!prepared.ok) {
    if (prepared.data === undefined) {
      return { ok: false, error: prepared.error }
    }
    return failWrite(prepared.data, { status: 'notExecuted', error: prepared.error })
  }

  const { write, parentCommentId, channel } = prepared.data
  const { requestedTarget } = write
  const outcome = await sendCommentWrite(prepared.data, signal)
  signal.throwIfAborted()
  if ('error' in outcome) {
    return failWrite(requestedTarget, outcome)
  }

  // Creation IDs and the optional author come from the response. For edits and deletions
  // the target and its owner were verified before dispatch.
  const identity =
    'commentId' in requestedTarget
      ? {
          threadId: requestedTarget.threadId,
          commentId: requestedTarget.commentId,
          commentType: requestedTarget.commentType,
          authorChannelId: channel.channelId,
        }
      : { commentType: write.operation === 'post' ? 'topLevel' : 'reply' }
  return success(
    outputSchema.parse({
      ...outcome,
      videoId: requestedTarget.videoId,
      ...identity,
      parentCommentId,
      error: null,
    }),
  )
}
