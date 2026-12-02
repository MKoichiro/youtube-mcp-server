import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { AppError } from '#src/errors/index'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { sendYoutubeApiRequest } from '#src/youtubeDataApi/sendYoutubeApiRequest'

/** A prepared insert body and the API method that accepts it. */
export type PlaylistInsertRequest =
  | { readonly method: 'playlists.insert'; readonly body: youtube_v3.Schema$Playlist }
  | { readonly method: 'playlistItems.insert'; readonly body: youtube_v3.Schema$PlaylistItem }

/** Internal outcome of one insert. Only the rejection mapper should consume the upstream body. */
export type PlaylistInsertOutcome =
  | { readonly kind: 'notExecuted'; readonly error: AppError }
  | { readonly kind: 'inserted'; readonly id: string }
  | {
      readonly kind: 'rejected'
      readonly method: PlaylistInsertRequest['method']
      readonly status: number
      readonly body: unknown
    }
  | { readonly kind: 'unconfirmed'; readonly method: PlaylistInsertRequest['method'] }

/**
 * Reads the resource ID shared by the two successful insert responses.
 *
 * @example
 * ```ts
 * insertedResourceSchema.parse({ id: 'item-A' }) // { id: 'item-A' }
 * ```
 */
const insertedResourceSchema = z.object({ id: z.string().min(1) })

/**
 * Submits a request to create a playlist on the selected channel or add a video to a playlist.
 *
 * @remarks
 * Immediately before sending, checks that the channel selected at the start of the tool call
 * is still active. If the check succeeds, sends the request once using the OAuth client
 * obtained for that channel at the start of the call.
 *
 * @param request - API method and resource body prepared for this insert.
 * @param channel - Client obtained for write access at the start of the Tool call.
 * @param signal - Cancels the operation, including the SDK request and response read.
 * @returns A channel check failure before dispatch, the inserted resource ID, an HTTP rejection,
 * or an unconfirmed outcome if the effect of the insert cannot be established.
 * @throws The caller's abort reason on cancellation or an unexpected setup error.
 */
export const sendPlaylistInsert = async (
  request: PlaylistInsertRequest,
  channel: ActiveChannelClient,
  signal: AbortSignal,
): Promise<PlaylistInsertOutcome> => {
  signal.throwIfAborted()
  const confirmed = await channel.confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return { kind: 'notExecuted', error: confirmed.error }
  }

  const response = await sendYoutubeApiRequest((options) => {
    const writeOptions = { ...options, redirect: 'error' as const }
    if (request.method === 'playlists.insert') {
      return channel.youtubeClient.playlists.insert(
        { part: ['snippet', 'status'], requestBody: request.body },
        writeOptions,
      )
    }
    return channel.youtubeClient.playlistItems.insert(
      { part: ['snippet'], requestBody: request.body },
      writeOptions,
    )
  }, signal)
  signal.throwIfAborted()

  if (response.kind !== 'requestError') {
    const { status } = response
    if (status >= 400 && status < 500 && status !== 408) {
      return {
        kind: 'rejected',
        method: request.method,
        status,
        body: response.kind === 'response' ? response.body : undefined,
      }
    }

    if (status >= 200 && status < 300 && response.kind === 'response') {
      const parsed = insertedResourceSchema.safeParse(response.body)
      if (
        parsed.success &&
        (request.method === 'playlistItems.insert' || PLAYLIST_ID_REGEX.test(parsed.data.id))
      ) {
        return { kind: 'inserted', id: parsed.data.id }
      }
    }
  }

  return { kind: 'unconfirmed', method: request.method }
}
