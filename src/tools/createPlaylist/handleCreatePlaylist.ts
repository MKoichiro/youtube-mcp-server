import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { failure, type Result, success } from '#src/result/index'
import {
  createPlaylist,
  type CreatePlaylistOutcome,
} from '#src/youtubeDataApi/playlists/createPlaylist'

import type { CreatePlaylistInput } from './schema/inputSchema.ts'
import type { CreatePlaylistResult } from './schema/structuredContentSchema.ts'

/**
 * Creates a playlist using the write authorization of the selected channel.
 *
 * @remarks
 * A failure retains the original application error for logging. Its public result body contains
 * only the error code and message in the error field.
 *
 * @param input - Validated playlist details with the privacy status already resolved.
 * @param getActiveChannelClient - Obtains the selected channel's client for write access.
 * @param signal - Cancels authorization and the insert request.
 * @returns A success with the created playlist's ID and URL, or a failure with the creation
 * status and public error details.
 * @throws Propagates cancellation and unexpected errors from authorization or playlist creation.
 */
export const handleCreatePlaylist = async (
  input: CreatePlaylistInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<CreatePlaylistResult, CreatePlaylistResult>> => {
  signal.throwIfAborted()
  const active = await getActiveChannelClient('write', signal)
  signal.throwIfAborted()

  const outcome: CreatePlaylistOutcome = active.ok
    ? await createPlaylist(input, active.data, signal)
    : { status: 'notExecuted', error: active.error }
  signal.throwIfAborted()

  if (outcome.status === 'created') {
    const { playlistId } = outcome
    return success({
      status: 'created',
      playlistId,
      playlistUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
      error: null,
    })
  }

  const { code, message } = outcome.error
  return failure(outcome.error, {
    status: outcome.status,
    playlistId: null,
    playlistUrl: null,
    error: { code, message },
  })
}
