import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { Result } from '#src/result/index'
import { handleCommentWrite } from '#src/tools/commentWrite/handleCommentWrite'

import type { DeleteCommentInput } from './schema/inputSchema.ts'
import {
  deleteCommentOutputSchema,
  type DeleteCommentResult,
} from './schema/structuredContentSchema.ts'

/**
 * Deletes one verified comment owned by the selected channel.
 *
 * @param input - Target identifiers and confirmed channel.
 * @param getActiveChannelClient - Obtains write access for the expected channel.
 * @param signal - Cancels the checks and the write.
 * @returns A promise resolving to the operation result or an error with the requested target.
 * An invalid video reference returns an error without a result body.
 * @throws Rejects on cancellation or an unexpected error.
 */
export const handleDeleteComment = (
  input: DeleteCommentInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<DeleteCommentResult, DeleteCommentResult>> =>
  handleCommentWrite(
    { operation: 'delete', input },
    deleteCommentOutputSchema,
    getActiveChannelClient,
    signal,
  )
