import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { Result } from '#src/result/index'
import { handleCommentWrite } from '#src/tools/commentWrite/handleCommentWrite'

import type { UpdateCommentInput } from './schema/inputSchema.ts'
import {
  updateCommentOutputSchema,
  type UpdateCommentResult,
} from './schema/structuredContentSchema.ts'

/**
 * Replaces the text of one verified comment owned by the selected channel.
 *
 * @param input - Target identifiers, confirmed channel and full replacement text.
 * @param getActiveChannelClient - Obtains write access for the expected channel.
 * @param signal - Cancels the checks and the write.
 * @returns A promise resolving to the operation result or an error with the requested target.
 * An invalid video reference returns an error without a result body.
 * @throws Rejects on cancellation or an unexpected error.
 */
export const handleUpdateComment = (
  input: UpdateCommentInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<UpdateCommentResult, UpdateCommentResult>> =>
  handleCommentWrite(
    { operation: 'update', input },
    updateCommentOutputSchema,
    getActiveChannelClient,
    signal,
  )
