import { z } from 'zod'

import { playlistItemsPageSchema } from '#src/tools/playlistPagination/playlistItemsPageSchema'

/**
 * Validates a page from list-playlist-items. Each row represents one occurrence of a video.
 * Unavailable values are null.
 *
 * @example
 * ```json
 * {
 *   "playlistId": "PLstudy",
 *   "items": [
 *     { "playlistItemId": "item-A", "playlistPosition": 1, "videoId": "01234567890", "title": "Practice" },
 *     { "playlistItemId": null, "playlistPosition": null, "videoId": "01234567890", "title": "Practice" }
 *   ],
 *   "nextCursor": null
 * }
 * ```
 */
export const listPlaylistItemsOutputSchema = playlistItemsPageSchema.extend({
  items: z
    .array(
      playlistItemsPageSchema.shape.items.element.extend({
        playlistItemId: z
          .string()
          .min(1)
          .nullable()
          .describe('The ID of this playlist entry, or null when unavailable.'),
        playlistPosition: z
          .int()
          .positive()
          .nullable()
          .describe('The one-based position in the full playlist, or null when unavailable.'),
      }),
    )
    .describe('Items in playlist order, including repeated entries.'),
})

/**
 * A successful page of items from the requested playlist.
 *
 * @useDeclaredType
 */
export type ListPlaylistItemsPage = z.output<typeof listPlaylistItemsOutputSchema>
