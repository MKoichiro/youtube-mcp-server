import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { Result } from '#src/result/index'
import { handleCommentWrite } from '#src/tools/commentWrite/handleCommentWrite'

import type { ReplyToCommentInput } from './schema/inputSchema.ts'
import {
  replyToCommentOutputSchema,
  type ReplyToCommentResult,
} from './schema/structuredContentSchema.ts'

/**
 * Replies once to the verified parent comment.
 *
 * @param input - Video, thread, parent, confirmed channel and original text.
 * @param getActiveChannelClient - Obtains write access for the expected channel.
 * @param signal - Cancels the checks and the write.
 * @returns A promise resolving to the operation result or an error with the requested target.
 * An invalid video reference returns an error without a result body.
 * @throws Rejects on cancellation or an unexpected error.
 */
export const handleReplyToComment = (
  input: ReplyToCommentInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ReplyToCommentResult, ReplyToCommentResult>> =>
  handleCommentWrite(
    { operation: 'reply', input },
    replyToCommentOutputSchema,
    getActiveChannelClient,
    signal,
  )
