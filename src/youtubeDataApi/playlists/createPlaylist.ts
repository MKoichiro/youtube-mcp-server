import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { mapPlaylistInsertFailure } from '#src/youtubeDataApi/mapYoutubeApiError'

import { sendPlaylistInsert } from './sendPlaylistInsert.ts'

/** Playlist details after input validation and application of the visibility default. */
export interface CreatePlaylistRequest {
  readonly title: string
  readonly description?: string
  readonly privacyStatus: 'private' | 'unlisted' | 'public'
}

/** Outcome of playlist creation for the handler, including the ID only on success. */
export type CreatePlaylistOutcome =
  | { readonly status: 'created'; readonly playlistId: string }
  | { readonly status: 'notExecuted' | 'failed' | 'unconfirmed'; readonly error: AppError }

/**
 * Creates an empty playlist for the selected channel.
 *
 * @param request - Validated title, optional description, and resolved privacy status.
 * @param channel - Client obtained for write access at the start of this operation.
 * @param signal - Cancels the channel check and the insert request.
 * @returns The created playlist ID, or the write status and its application error.
 * @throws Propagates cancellation and unexpected errors from the send operation.
 */
export const createPlaylist = async (
  request: CreatePlaylistRequest,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<CreatePlaylistOutcome> => {
  const { title, description, privacyStatus } = request
  const outcome = await sendPlaylistInsert(
    {
      method: 'playlists.insert',
      body: {
        snippet: { title, ...(description === undefined ? {} : { description }) },
        status: { privacyStatus },
      },
    },
    channel,
    signal,
  )
  signal.throwIfAborted()

  if (outcome.kind === 'inserted') {
    return { status: 'created', playlistId: outcome.id }
  }

  const { error } = mapPlaylistInsertFailure(outcome)
  return { status: outcome.kind === 'rejected' ? 'failed' : outcome.kind, error }
}
