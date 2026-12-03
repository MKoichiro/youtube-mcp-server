import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { deletePlaylist } from '#src/youtubeDataApi/playlists/deletePlaylist'

import type { DeletePlaylistInput } from './schema/inputSchema.ts'
import {
  deletePlaylistOutputSchema,
  type DeletePlaylistResult,
} from './schema/structuredContentSchema.ts'

/**
 * Deletes one playlist owned by the selected channel.
 *
 * @param input - Validated playlist reference supplied to the tool.
 * @param getActiveChannelClient - Obtains write access for the channel selected at the start.
 * @param signal - Cancels authorization, the ownership check, and the deletion.
 * @returns The result for the normalized playlist ID, or an error without a result body
 * if the playlist reference is invalid. A failure retains the original application error.
 * @throws Propagates cancellation and unexpected errors.
 */
export const handleDeletePlaylist = async (
  input: DeletePlaylistInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<DeletePlaylistResult, DeletePlaylistResult>> => {
  signal.throwIfAborted()
  const target = normalizePlaylistId(input.playlist)
  if (!target.ok) {
    return target
  }
  const playlistId = target.data

  /**
   * @param status - Whether the deletion was not sent, was rejected, or could not be confirmed.
   * @param error - Original error from authorization, the ownership check, or the deletion.
   * @returns A failure with the normalized ID, status, and public error details.
   */
  const failDeletion = (
    status: Exclude<DeletePlaylistResult['status'], 'deleted'>,
    error: AppError,
  ) =>
    failure(
      error,
      deletePlaylistOutputSchema.parse({
        playlistId,
        status,
        error: { code: error.code, message: error.message },
      }),
    )

  const active = await getActiveChannelClient('write', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return failDeletion('notExecuted', active.error)
  }

  const owned = await confirmOwnedPlaylistTarget(playlistId, active.data, signal)
  signal.throwIfAborted()
  if (!owned.ok) {
    return failDeletion('notExecuted', owned.error)
  }

  const outcome = await deletePlaylist(playlistId, active.data, signal)
  signal.throwIfAborted()
  if (outcome.status === 'deleted') {
    return success({ playlistId, status: 'deleted', error: null })
  }
  return failDeletion(outcome.status, outcome.error)
}
