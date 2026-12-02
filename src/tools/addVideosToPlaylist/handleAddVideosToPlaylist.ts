import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { normalizeVideoId } from '#src/videoId'
import {
  addVideoToPlaylist,
  type AddVideoToPlaylistOutcome,
} from '#src/youtubeDataApi/playlists/addVideoToPlaylist'
import { confirmPlaylistWriteTarget } from '#src/youtubeDataApi/playlists/confirmPlaylistWriteTarget'

import type { AddVideosToPlaylistInput } from './schema/inputSchema.ts'
import type { AddVideosToPlaylistResult } from './schema/structuredContentSchema.ts'

/**
 * Selects the error fields exposed in a playlist addition result.
 *
 * @param error - Application error from validation, authorization, or a playlist request.
 * @returns The public error code and message.
 */
const toPublicError = ({ code, message }: AppError) => ({ code, message })

/**
 * Adds videos in input order using the channel selected at the start of the request.
 *
 * @param input - Validated destination and one to ten original video references.
 * @param getActiveChannelClient - Obtains the selected channel's client for write access.
 * @param signal - Cancels authorization, destination verification, and video insertion.
 * @returns A success with all items if processing finishes, including video-specific failures.
 * An operation-wide stop returns a failure with the original error and all items in input order.
 * An invalid destination returns a failure without a result body.
 * @throws Propagates cancellation and unexpected errors.
 */
export const handleAddVideosToPlaylist = async (
  input: AddVideosToPlaylistInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<AddVideosToPlaylistResult, AddVideosToPlaylistResult>> => {
  signal.throwIfAborted()
  const playlist = normalizePlaylistId(input.playlist)
  if (!playlist.ok) {
    return playlist
  }

  const playlistId = playlist.data
  const result: AddVideosToPlaylistResult = {
    playlistId,
    playlistUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
    items: input.videos.map((reference) => ({
      input: reference,
      status: 'notExecuted',
      playlistItemId: null,
      error: null,
    })),
    stopReason: null,
  }

  const active = await getActiveChannelClient('write', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    result.stopReason = toPublicError(active.error)
    return failure(active.error, result)
  }

  const target = await confirmPlaylistWriteTarget(playlistId, active.data, signal)
  signal.throwIfAborted()
  if (!target.ok) {
    result.stopReason = toPublicError(target.error)
    return failure(target.error, result)
  }

  for (const [index, { input: reference }] of result.items.entries()) {
    const video = normalizeVideoId(reference)
    const outcome: AddVideoToPlaylistOutcome = video.ok
      ? await addVideoToPlaylist({ playlistId, videoId: video.data }, active.data, signal)
      : { status: 'failed', scope: 'video', error: video.error }
    signal.throwIfAborted()

    if (outcome.status === 'added') {
      result.items[index] = {
        input: reference,
        status: 'added',
        playlistItemId: outcome.playlistItemId,
        error: null,
      }
      continue
    }

    const error = toPublicError(outcome.error)
    if (outcome.status !== 'notExecuted') {
      result.items[index] = {
        input: reference,
        status: outcome.status,
        playlistItemId: null,
        error,
      }
    }
    if (outcome.scope === 'operation') {
      result.stopReason = error
      return failure(outcome.error, result)
    }
  }

  return success(result)
}
