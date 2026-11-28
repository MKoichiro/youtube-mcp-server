import { z } from 'zod'

/**
 * Validates one successful page of playlist items. Every page carries the playlist ID and retains
 * item order and duplicates.
 *
 * @remarks
 * Both fields of each item are required, with null for unavailable values.
 *
 * @example
 * A page with a repeated video and an item with no video ID.
 * ```json
 * {
 *   "playlistId": "PL1234567890abcdefghijklmnopqrstuv",
 *   "items": [
 *     { "videoId": "01234567890", "title": "Practice" },
 *     { "videoId": null, "title": "Notes" },
 *     { "videoId": "01234567890", "title": "Practice" }
 *   ],
 *   "nextCursor": "videos-page-2"
 * }
 * ```
 *
 * @example
 * An empty playlist still includes its ID.
 * ```json
 * { "playlistId": "PL1234567890abcdefghijklmnopqrstuv", "items": [], "nextCursor": null }
 * ```
 */
export const listPlaylistItemsOutputSchema = z.strictObject({
  playlistId: z.string().describe('The normalized ID of the requested playlist.'),
  items: z
    .array(
      z.strictObject({
        videoId: z.string().nullable().describe('The YouTube video ID, or null when unavailable.'),
        title: z.string().nullable().describe('The video title, or null when unavailable.'),
      }),
    )
    .describe('Items in playlist order, including repeated entries.'),
  nextCursor: z.string().nullable().describe('Cursor for the next page, or null on the last page.'),
})

/**
 * A successful page of items from the requested playlist.
 *
 * @useDeclaredType
 */
export type ListPlaylistItemsPage = z.output<typeof listPlaylistItemsOutputSchema>
