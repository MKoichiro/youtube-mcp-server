import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { mapPlaylistManagementFailure } from '#src/youtubeDataApi/mapYoutubeApiError'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import { classifyPlaylistManagementResponse } from './classifyPlaylistManagementResponse.ts'

/** Result of deleting one playlist, retaining the application error on failure. */
export type DeletePlaylistOutcome =
  | { readonly status: 'deleted' }
  | { readonly status: 'notExecuted' | 'failed' | 'unconfirmed'; readonly error: AppError }

/**
 * Deletes an owned playlist once after confirming the selected channel.
 *
 * @param playlistId - Normalized ID already confirmed to belong to the selected channel.
 * @param channel - OAuth client and channel check obtained at the start of the operation.
 * @param signal - Cancels the channel check, deletion request, and response read.
 * @returns The deletion status. A failed channel check prevents dispatch. HTTP 204 confirms
 * deletion, a rejection is failed, and an unknown effect is unconfirmed.
 * @throws Propagates cancellation and unexpected setup errors.
 */
export const deletePlaylist = async (
  playlistId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<DeletePlaylistOutcome> => {
  signal.throwIfAborted()
  const confirmed = await channel.confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return { status: 'notExecuted', error: confirmed.error }
  }

  const response = await sendYoutubeApiRequest(
    (options) =>
      channel.youtubeClient.playlists.delete({ id: playlistId }, { ...options, redirect: 'error' }),
    signal,
  )
  signal.throwIfAborted()

  const method = 'playlists.delete'
  const outcome = classifyPlaylistManagementResponse({ method }, response)
  if (outcome.kind === 'deleted') {
    return { status: 'deleted' }
  }
  if (outcome.kind === 'rejected') {
    const { error } = mapPlaylistManagementFailure(outcome)
    return { status: 'failed', error }
  }
  const { error } = mapPlaylistManagementFailure({ kind: 'unconfirmed', method })
  return { status: 'unconfirmed', error }
}
