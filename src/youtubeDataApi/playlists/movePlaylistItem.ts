import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { mapPlaylistManagementFailure } from '#src/youtubeDataApi/mapYoutubeApiError'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import { classifyPlaylistManagementResponse } from './classifyPlaylistManagementResponse.ts'
import type { PlaylistItemForMove } from './fetchPlaylistItemForMove.ts'

/** Result of moving one item. Only a confirmed move carries its one-based position. */
export type MovePlaylistItemOutcome =
  | { readonly status: 'moved'; readonly playlistPosition: number }
  | { readonly status: 'notExecuted' | 'failed' | 'unconfirmed'; readonly error: AppError }

/**
 * Moves the verified occurrence once, including when it is already at the requested position.
 *
 * @param item - Item, containing playlist, and video reference verified by fetchPlaylistItemForMove.
 * @param playlistPosition - One-based destination already checked against the owned playlist's item count.
 * @param channel - OAuth client and selection check obtained at the start of the write.
 * @param signal - Cancels the selection check, update request, and response-body read.
 * @returns A promise resolving to the confirmed position or a failure. A failed selection check
 * prevents dispatch. After dispatch, a rejection is failed and an unknown effect is unconfirmed.
 * @throws Propagates cancellation and unexpected setup errors.
 */
export const movePlaylistItem = async (
  item: PlaylistItemForMove,
  playlistPosition: number,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<MovePlaylistItemOutcome> => {
  signal.throwIfAborted()
  const body = {
    id: item.id,
    snippet: {
      playlistId: item.snippet.playlistId,
      resourceId: item.snippet.resourceId,
      position: playlistPosition - 1,
    },
  }

  const confirmed = await channel.confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return { status: 'notExecuted', error: confirmed.error }
  }

  const response = await sendYoutubeApiRequest(
    (options) =>
      channel.youtubeClient.playlistItems.update(
        { part: ['snippet'], fields: 'id,snippet(playlistId,position)', requestBody: body },
        { ...options, redirect: 'error' },
      ),
    signal,
  )
  signal.throwIfAborted()

  const method = 'playlistItems.update'
  const outcome = classifyPlaylistManagementResponse({ method, body }, response)
  if (outcome.kind === 'moved') {
    return { status: 'moved', playlistPosition: outcome.playlistPosition }
  }
  if (outcome.kind === 'rejected') {
    const { error } = mapPlaylistManagementFailure(outcome)
    return { status: 'failed', error }
  }

  const { error } = mapPlaylistManagementFailure({ kind: 'unconfirmed', method })
  return { status: 'unconfirmed', error }
}
