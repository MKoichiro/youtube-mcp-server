import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { Result } from '#src/result/index'
import { handleCommentWrite } from '#src/tools/commentWrite/handleCommentWrite'

import type { PostCommentInput } from './schema/inputSchema.ts'
import {
  postCommentOutputSchema,
  type PostCommentResult,
} from './schema/structuredContentSchema.ts'

/**
 * Posts one new parent comment on a video.
 *
 * @param input - Video reference, confirmed channel and original text.
 * @param getActiveChannelClient - Obtains write access for the expected channel.
 * @param signal - Cancels the checks and the write.
 * @returns A promise resolving to the operation result or an error with the requested target.
 * An invalid video reference returns an error without a result body.
 * @throws Rejects on cancellation or an unexpected error.
 */
export const handlePostComment = (
  input: PostCommentInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<PostCommentResult, PostCommentResult>> =>
  handleCommentWrite(
    { operation: 'post', input },
    postCommentOutputSchema,
    getActiveChannelClient,
    signal,
  )
