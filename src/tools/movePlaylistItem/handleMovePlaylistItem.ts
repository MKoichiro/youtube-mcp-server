import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { fetchPlaylistItemForMove } from '#src/youtubeDataApi/playlists/fetchPlaylistItemForMove'
import { movePlaylistItem } from '#src/youtubeDataApi/playlists/movePlaylistItem'

import type { MovePlaylistItemInput } from './schema/inputSchema.ts'
import {
  movePlaylistItemOutputSchema,
  type MovePlaylistItemResult,
} from './schema/structuredContentSchema.ts'

/**
 * Moves one playlist entry to a one-based position in an owned playlist.
 *
 * @param input - Validated playlist reference, exact entry ID, and destination.
 * @param getActiveChannelClient - Obtains write access for the selected channel.
 * @param signal - Cancels authorization, lookups, and the update.
 * @returns A promise resolving to the confirmed position on success. After normalization,
 * failures include the target IDs, status, and public error. An invalid playlist reference
 * returns an input error without a result body.
 * @throws Propagates cancellation and unexpected errors.
 */
export const handleMovePlaylistItem = async (
  input: MovePlaylistItemInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<MovePlaylistItemResult, MovePlaylistItemResult>> => {
  signal.throwIfAborted()
  const { playlist, playlistItemId, playlistPosition } = input
  const target = normalizePlaylistId(playlist)
  if (!target.ok) {
    return target
  }
  const playlistId = target.data

  /**
   * @param status - Whether the update was not sent, was rejected, or could not be confirmed.
   * @param error - Application error that explains the outcome.
   * @returns A failure retaining the original error and the public result for this entry.
   */
  const failMove = (status: Exclude<MovePlaylistItemResult['status'], 'moved'>, error: AppError) =>
    failure(
      error,
      movePlaylistItemOutputSchema.parse({
        playlistId,
        playlistItemId,
        status,
        error: { code: error.code, message: error.message },
      }),
    )

  const active = await getActiveChannelClient('write', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return failMove('notExecuted', active.error)
  }

  const owned = await confirmOwnedPlaylistTarget(playlistId, active.data, signal, 'itemCount')
  signal.throwIfAborted()
  if (!owned.ok) {
    return failMove('notExecuted', owned.error)
  }
  if (playlistPosition > owned.data) {
    return failMove(
      'notExecuted',
      new AppError(EN.PLAYLIST_ITEM_MOVE_TARGET_INVALID, {
        params: { reason: 'positionOutOfRange', itemCount: owned.data },
      }),
    )
  }

  const lookup = await fetchPlaylistItemForMove(
    playlistId,
    playlistItemId,
    active.data.youtubeClient,
    signal,
  )
  signal.throwIfAborted()
  if (!lookup.ok) {
    return failMove('notExecuted', lookup.error)
  }
  if (lookup.data.kind !== 'found') {
    return failMove(
      'notExecuted',
      new AppError(EN.PLAYLIST_ITEM_MOVE_TARGET_INVALID, { params: { reason: lookup.data.kind } }),
    )
  }

  const outcome = await movePlaylistItem(lookup.data.item, playlistPosition, active.data, signal)
  signal.throwIfAborted()
  if (outcome.status === 'moved') {
    return success({
      playlistId,
      playlistItemId,
      status: 'moved',
      playlistPosition: outcome.playlistPosition,
      error: null,
    })
  }
  return failMove(outcome.status, outcome.error)
}
