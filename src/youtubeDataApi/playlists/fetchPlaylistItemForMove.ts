import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { VIDEO_ID_REGEX } from '#src/videoId'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

/**
 * Reads the item ID, containing playlist, and video reference needed for a move.
 *
 * @example
 * ```ts
 * playlistItemForMoveSchema.parse({
 *   id: 'item-B',
 *   snippet: {
 *     playlistId: 'PLstudy',
 *     resourceId: { kind: 'youtube#video', videoId: 'dQw4w9WgXcQ' },
 *   },
 * })
 * ```
 */
const playlistItemForMoveSchema = z.object({
  id: z.string().min(1),
  snippet: z.object({
    playlistId: z.string().regex(PLAYLIST_ID_REGEX),
    resourceId: z.object({
      kind: z.literal('youtube#video'),
      videoId: z.string().regex(VIDEO_ID_REGEX),
    }),
  }),
})

/**
 * Accepts a complete lookup for a single item ID, including an empty result.
 *
 * @example
 * ```ts
 * moveLookupResponseSchema.parse({ items: [] })
 * ```
 */
const moveLookupResponseSchema = z.object({
  items: z.array(playlistItemForMoveSchema).max(1),
  nextPageToken: z.null().optional(),
})

/**
 * Verified item fields to retain when setting the new position.
 *
 * @useDeclaredType
 */
export type PlaylistItemForMove = z.output<typeof playlistItemForMoveSchema>

/** Outcome of looking up one entry before a move. Only a matching entry can be updated. */
export type PlaylistItemMoveLookup =
  | { readonly kind: 'found'; readonly item: PlaylistItemForMove }
  | { readonly kind: 'notFound' }
  | { readonly kind: 'differentPlaylist' }

/**
 * Looks up the requested occurrence by item ID and checks its containing playlist.
 *
 * @param playlistId - Normalized ID of the playlist already confirmed to be owned.
 * @param playlistItemId - Single validated entry ID selected for the move.
 * @param youtubeClient - OAuth client used to confirm ownership at the start of the call.
 * @param signal - Cancels the lookup and response-body read.
 * @returns A promise resolving to the matching item, a missing-item or different-playlist outcome,
 * or a failure. An invalid or incomplete response or an unexpected item ID yields error 3006.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchPlaylistItemForMove = async (
  playlistId: string,
  playlistItemId: string,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<PlaylistItemMoveLookup>> => {
  signal.throwIfAborted()
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.playlistItems.list(
        {
          id: [playlistItemId],
          part: ['snippet'],
          maxResults: 2,
          fields: 'nextPageToken,items(id,snippet(playlistId,resourceId(kind,videoId)))',
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'playlistItems.list', authMethod: 'oauth', hasPageToken: false },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }

  const parsed = moveLookupResponseSchema.safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }

  const [item] = parsed.data.items
  if (item === undefined) {
    return success({ kind: 'notFound' })
  }
  if (item.id !== playlistItemId) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: [{ path: '$.items.0.id', message: 'Unexpected playlist item ID.' }] },
    })
  }
  if (item.snippet.playlistId !== playlistId) {
    return success({ kind: 'differentPlaylist' })
  }
  return success({ kind: 'found', item })
}
