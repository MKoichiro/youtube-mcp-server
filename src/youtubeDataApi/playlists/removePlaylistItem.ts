import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { mapPlaylistManagementFailure } from '#src/youtubeDataApi/mapYoutubeApiError'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'

import { classifyPlaylistManagementResponse } from './classifyPlaylistManagementResponse.ts'

/** Result of removing one item, including whether a failure stops the whole operation. */
export type RemovePlaylistItemOutcome =
  | { readonly status: 'removed' }
  | { readonly status: 'failed'; readonly error: AppError; readonly scope: 'item' | 'operation' }
  | {
      readonly status: 'notExecuted' | 'unconfirmed'
      readonly error: AppError
      readonly scope: 'operation'
    }

/**
 * Removes one playlist item after the handler has confirmed its membership.
 *
 * @param playlistItemId - Exact item ID verified to belong to the target playlist.
 * @param channel - OAuth client and channel check obtained at the start of the write.
 * @param signal - Cancels the operation, including the SDK request and response read.
 * @returns A promise resolving to the removal status. A channel check failure prevents dispatch.
 * Among failures, only a confirmed rejection for a missing item allows the next ID to proceed.
 * @throws Propagates the caller's abort reason or an unexpected setup error.
 */
export const removePlaylistItem = async (
  playlistItemId: string,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<RemovePlaylistItemOutcome> => {
  signal.throwIfAborted()
  const confirmed = await channel.confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return { status: 'notExecuted', error: confirmed.error, scope: 'operation' }
  }

  const response = await sendYoutubeApiRequest(
    (options) =>
      channel.youtubeClient.playlistItems.delete(
        { id: playlistItemId },
        { ...options, redirect: 'error' },
      ),
    signal,
  )
  signal.throwIfAborted()

  const method = 'playlistItems.delete'
  const outcome = classifyPlaylistManagementResponse({ method }, response)
  if (outcome.kind === 'removed') {
    return { status: 'removed' }
  }
  if (outcome.kind === 'rejected') {
    return { status: 'failed', ...mapPlaylistManagementFailure(outcome) }
  }

  const { error } = mapPlaylistManagementFailure({ kind: 'unconfirmed', method })
  return { status: 'unconfirmed', error, scope: 'operation' }
}
