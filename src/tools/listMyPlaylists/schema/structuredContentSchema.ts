import { z } from 'zod'

/**
 * Validates one successful page of owned playlists. All three fields of each entry are required and
 * unavailable values are null.
 *
 * @remarks
 * An item count of zero denotes an empty playlist. A null count denotes an unknown size.
 *
 * @example
 * A page with a continuation cursor, an empty playlist, and a playlist of unknown size.
 * ```json
 * {
 *   "playlists": [
 *     { "playlistId": "PL1234567890abcdefghijklmnopqrstuv", "title": "Review", "itemCount": 0 },
 *     { "playlistId": null, "title": "Study", "itemCount": null }
 *   ],
 *   "nextCursor": "my-lists-page-2"
 * }
 * ```
 *
 * @example
 * The active channel owns no playlists.
 * ```json
 * { "playlists": [], "nextCursor": null }
 * ```
 */
export const listMyPlaylistsOutputSchema = z.strictObject({
  playlists: z
    .array(
      z.strictObject({
        playlistId: z.string().nullable().describe('The playlist ID, or null when unavailable.'),
        title: z.string().nullable().describe('The playlist title, or null when unavailable.'),
        itemCount: z
          .int()
          .nonnegative()
          .nullable()
          .describe('Total items in the playlist, or null when unknown.'),
      }),
    )
    .describe('Playlists owned by the active channel, in YouTube response order.'),
  nextCursor: z.string().nullable().describe('Cursor for the next page, or null on the last page.'),
})

/**
 * A successful page of playlists owned by the active channel.
 *
 * @useDeclaredType
 */
export type ListMyPlaylistsPage = z.output<typeof listMyPlaylistsOutputSchema>
