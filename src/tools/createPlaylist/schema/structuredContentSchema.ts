import { z } from 'zod'

import { PLAYLIST_ID_REGEX } from '#src/playlistId'

/**
 * Validates the four public fields returned after a playlist creation request.
 *
 * @example
 * ```json
 * {
 *   "status": "created",
 *   "playlistId": "PL123",
 *   "playlistUrl": "https://www.youtube.com/playlist?list=PL123",
 *   "error": null
 * }
 * ```
 *
 * @example
 * ```json
 * {
 *   "status": "unconfirmed",
 *   "playlistId": null,
 *   "playlistUrl": null,
 *   "error": {
 *     "code": 3304,
 *     "message": "The write may have taken effect. Check your playlists on YouTube before deciding whether to try again."
 *   }
 * }
 * ```
 */
export const createPlaylistOutputSchema = z.discriminatedUnion('status', [
  z
    .strictObject({
      status: z.literal('created'),
      playlistId: z.string().regex(PLAYLIST_ID_REGEX),
      playlistUrl: z.string().describe('The canonical YouTube URL for playlistId.'),
      error: z.null(),
    })
    .refine(
      ({ playlistId, playlistUrl }) =>
        playlistUrl === `https://www.youtube.com/playlist?list=${playlistId}`,
      {
        path: ['playlistUrl'],
        error: 'The playlist URL must match the created playlist ID.',
      },
    ),
  z.strictObject({
    status: z.enum(['notExecuted', 'failed', 'unconfirmed']),
    playlistId: z.null(),
    playlistUrl: z.null(),
    error: z.strictObject({ code: z.int(), message: z.string() }),
  }),
])

/**
 * Public creation result, narrowed by status.
 *
 * @useDeclaredType
 */
export type CreatePlaylistResult = z.output<typeof createPlaylistOutputSchema>
