import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { fetchPlaylistForUpdate } from '#src/youtubeDataApi/playlists/fetchPlaylistForUpdate'
import { updatePlaylist } from '#src/youtubeDataApi/playlists/updatePlaylist'

import type { UpdatePlaylistInput } from './schema/inputSchema.ts'
import {
  updatePlaylistOutputSchema,
  type UpdatePlaylistResult,
} from './schema/structuredContentSchema.ts'

/**
 * Applies the requested edits to a playlist owned by the selected channel.
 *
 * @param input - Validated playlist reference and at least one edit.
 * @param getActiveChannelClient - Obtains write access for the channel selected at the start.
 * @param signal - Cancels authorization, the ownership check, the lookup, and the update.
 * @returns The result for the normalized playlist ID, or an error without a result body
 * if the playlist reference is invalid. A failure retains the original application error.
 * @throws Propagates cancellation and unexpected errors.
 */
export const handleUpdatePlaylist = async (
  input: UpdatePlaylistInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<UpdatePlaylistResult, UpdatePlaylistResult>> => {
  signal.throwIfAborted()
  const { playlist, ...edits } = input
  const target = normalizePlaylistId(playlist)
  if (!target.ok) {
    return target
  }
  const playlistId = target.data

  /**
   * @param status - Whether the update was not sent, was rejected, or could not be confirmed.
   * @param error - Original error from authorization, a lookup, or the update.
   * @returns A failure with the normalized ID, status, and public error details.
   */
  const failUpdate = (
    status: Exclude<UpdatePlaylistResult['status'], 'updated'>,
    error: AppError,
  ) =>
    failure(
      error,
      updatePlaylistOutputSchema.parse({
        playlistId,
        status,
        error: { code: error.code, message: error.message },
      }),
    )

  const active = await getActiveChannelClient('write', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return failUpdate('notExecuted', active.error)
  }

  const owned = await confirmOwnedPlaylistTarget(playlistId, active.data, signal)
  signal.throwIfAborted()
  if (!owned.ok) {
    return failUpdate('notExecuted', owned.error)
  }

  const original = await fetchPlaylistForUpdate(
    playlistId,
    edits.privacyStatus !== undefined,
    active.data.youtubeClient,
    signal,
  )
  signal.throwIfAborted()
  if (!original.ok) {
    return failUpdate('notExecuted', original.error)
  }

  const outcome = await updatePlaylist(original.data, edits, active.data, signal)
  signal.throwIfAborted()
  if (outcome.status === 'updated') {
    return success({ playlistId, status: 'updated', error: null })
  }
  return failUpdate(outcome.status, outcome.error)
}
