import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { mapPlaylistInsertFailure } from '#src/youtubeDataApi/mapYoutubeApiError'

import { sendPlaylistInsert } from './sendPlaylistInsert.ts'

/** A confirmed destination and one normalized video ID. */
export interface AddVideoToPlaylistRequest {
  readonly playlistId: string
  readonly videoId: string
}

/** The result of one addition, including whether a rejection applies only to this video. */
export type AddVideoToPlaylistOutcome =
  | { readonly status: 'added'; readonly playlistItemId: string }
  | { readonly status: 'failed'; readonly error: AppError; readonly scope: 'video' | 'operation' }
  | {
      readonly status: 'notExecuted' | 'unconfirmed'
      readonly error: AppError
      readonly scope: 'operation'
    }

/**
 * Adds one video to a playlist after the handler has verified the destination.
 *
 * @param request - The verified playlist ID and the normalized video ID for this addition.
 * @param channel - OAuth client and channel check obtained at the start of the write.
 * @param signal - Cancels the operation, including the insert request and response read.
 * @returns A promise resolving to the playlist item ID on success, or the write status, error,
 * and scope on failure. Only a video-specific rejection allows the next video to proceed.
 * @throws Propagates cancellation and unexpected errors from the send operation.
 */
export const addVideoToPlaylist = async (
  request: AddVideoToPlaylistRequest,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<AddVideoToPlaylistOutcome> => {
  const { playlistId, videoId } = request
  const outcome = await sendPlaylistInsert(
    {
      method: 'playlistItems.insert',
      body: { snippet: { playlistId, resourceId: { kind: 'youtube#video', videoId } } },
    },
    channel,
    signal,
  )
  signal.throwIfAborted()

  if (outcome.kind === 'inserted') {
    return { status: 'added', playlistItemId: outcome.id }
  }

  const { error, scope } = mapPlaylistInsertFailure(outcome)
  if (outcome.kind === 'rejected') {
    return { status: 'failed', error, scope }
  }
  return { status: outcome.kind, error, scope: 'operation' }
}
