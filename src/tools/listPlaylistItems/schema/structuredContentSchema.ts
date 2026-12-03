import { z } from 'zod'

import { playlistItemsPageSchema } from '#src/tools/playlistPagination/playlistItemsPageSchema'
import { VIDEO_ID_REGEX } from '#src/videoId'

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
const listPlaylistItemsPageSchema = playlistItemsPageSchema.extend({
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
export type ListPlaylistItemsPage = z.output<typeof listPlaylistItemsPageSchema>

const listedItem = listPlaylistItemsPageSchema.shape.items.element

/**
 * Validates a regular page or a complete search with one error for each invalid video reference.
 *
 * @example
 * A regular page with no entries.
 * ```json
 * { "playlistId": "PLstudy", "items": [], "nextCursor": null }
 * ```
 *
 * @example
 * A search with one match and no invalid inputs.
 * ```json
 * {
 *   "playlistId": "PLstudy",
 *   "items": [{ "playlistItemId": "item-A", "playlistPosition": 2, "videoId": "01234567890", "title": null }],
 *   "nextCursor": null,
 *   "inputErrors": []
 * }
 * ```
 */
export const listPlaylistItemsOutputSchema = z.union([
  listPlaylistItemsPageSchema,
  listPlaylistItemsPageSchema.extend({
    items: z.array(
      listedItem.extend({
        playlistItemId: listedItem.shape.playlistItemId.unwrap(),
        playlistPosition: listedItem.shape.playlistPosition.unwrap(),
        videoId: listedItem.shape.videoId.unwrap().regex(VIDEO_ID_REGEX),
      }),
    ),
    nextCursor: z.null(),
    inputErrors: z
      .array(
        z.strictObject({
          input: z.string(),
          error: z.strictObject({ code: z.int(), message: z.string() }),
        }),
      )
      .describe('Invalid video references in input order. Empty if every reference was valid.'),
  }),
])
