import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'

/**
 * Validates one page of public playlists from the specified channel.
 *
 * @example
 * The final page contains an empty playlist and a playlist of unknown size.
 * ```json
 * {
 *   "channelId": "UCabcdefghijklmnopqrstuv",
 *   "playlists": [
 *     { "playlistId": "PLstudy", "title": "Study", "itemCount": 0 },
 *     { "playlistId": null, "title": "Review", "itemCount": null }
 *   ],
 *   "nextCursor": null
 * }
 * ```
 *
 * @example
 * The current page has no public playlists and a later page is available.
 * ```json
 * { "channelId": "UCabcdefghijklmnopqrstuv", "playlists": [], "nextCursor": "channel-playlists-page-2" }
 * ```
 */
export const listChannelPlaylistsOutputSchema = z.strictObject({
  channelId: z.string().regex(CHANNEL_ID_REGEX).describe('The ID of the channel being listed.'),
  playlists: z
    .array(
      z.strictObject({
        playlistId: z
          .string()
          .regex(PLAYLIST_ID_REGEX)
          .nullable()
          .describe('The playlist ID, or null when unavailable.'),
        title: z.string().nullable().describe('The playlist title, or null when unavailable.'),
        itemCount: z
          .int()
          .nonnegative()
          .nullable()
          .describe('Total items in the playlist, or null when unknown.'),
      }),
    )
    .describe('Public playlists on this page, in YouTube response order.'),
  nextCursor: z
    .string()
    .min(1)
    .nullable()
    .describe('Cursor for the next page, or null on the last page.'),
})

/**
 * A successful page of public playlists from the specified channel.
 *
 * @useDeclaredType
 */
export type ListChannelPlaylistsPage = z.output<typeof listChannelPlaylistsOutputSchema>
