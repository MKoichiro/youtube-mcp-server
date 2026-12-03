import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { findPlaylistItemIdsInPlaylist } from '#src/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist'
import { removePlaylistItem } from '#src/youtubeDataApi/playlists/removePlaylistItem'

import type { RemoveVideosFromPlaylistInput } from './schema/inputSchema.ts'
import type { RemoveVideosFromPlaylistResult } from './schema/structuredContentSchema.ts'

/**
 * Removes distinct entries from an owned playlist in order of first occurrence.
 *
 * @param input - Validated playlist reference and the entry IDs selected for removal.
 * @param getActiveChannelClient - Obtains write access for the channel selected at the start.
 * @param signal - Cancels authorization, ownership and membership checks, and deletion.
 * @returns A promise resolving to all item results on completion, including individual failures.
 * An operation-wide stop returns the original error and all item results with a stop reason.
 * An invalid playlist reference returns an error without a result body.
 * @throws Propagates cancellation and unexpected errors.
 */
export const handleRemoveVideosFromPlaylist = async (
  input: RemoveVideosFromPlaylistInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<RemoveVideosFromPlaylistResult, RemoveVideosFromPlaylistResult>> => {
  signal.throwIfAborted()
  const playlist = normalizePlaylistId(input.playlist)
  if (!playlist.ok) {
    return playlist
  }

  const playlistId = playlist.data
  const ids = new Set(input.playlistItemIds)
  const items: RemoveVideosFromPlaylistResult['items'] = Array.from(ids, (playlistItemId) => ({
    playlistItemId,
    status: 'notExecuted',
    error: null,
  }))

  /**
   * @param error - The authorization, lookup, or deletion error that stopped the operation.
   * @returns A failure with the original error, the ordered rows, and the public stop reason.
   */
  const stopRemoval = (error: AppError) =>
    failure(error, { playlistId, items, stopReason: { code: error.code, message: error.message } })

  const active = await getActiveChannelClient('write', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return stopRemoval(active.error)
  }

  const owned = await confirmOwnedPlaylistTarget(playlistId, active.data, signal)
  signal.throwIfAborted()
  if (!owned.ok) {
    return stopRemoval(owned.error)
  }

  const membership = await findPlaylistItemIdsInPlaylist(
    playlistId,
    ids,
    active.data.youtubeClient,
    signal,
  )
  signal.throwIfAborted()
  if (!membership.ok) {
    return stopRemoval(membership.error)
  }

  // Record every known absence before a deletion can stop the operation.
  for (const item of items) {
    if (!membership.data.has(item.playlistItemId)) {
      item.status = 'notFound'
    }
  }

  for (const [index, { playlistItemId, status }] of items.entries()) {
    if (status === 'notFound') {
      continue
    }

    const outcome = await removePlaylistItem(playlistItemId, active.data, signal)
    signal.throwIfAborted()
    if (outcome.status === 'removed') {
      items[index] = { playlistItemId, status: 'removed', error: null }
      continue
    }

    if (outcome.status !== 'notExecuted') {
      const { code, message } = outcome.error
      items[index] = { playlistItemId, status: outcome.status, error: { code, message } }
    }
    if (outcome.scope === 'operation') {
      return stopRemoval(outcome.error)
    }
  }

  return success({ playlistId, items, stopReason: null })
}
