import { z } from 'zod'

/**
 * Validates one playlist entry ID and preserves it for the membership lookup.
 *
 * @example
 * ```ts
 * playlistItemIdSchema.parse('item.C_12-xy')
 * ```
 */
const playlistItemIdSchema = z
  .string()
  .min(1, { error: 'The playlist item ID must not be empty.', abort: true })
  .regex(/^\S/u, 'The playlist item ID must not start with whitespace.')
  .regex(/\S$/u, 'The playlist item ID must not end with whitespace.')
  .regex(/^[^,]*$/u, 'Pass each playlist item ID in a separate array element, without commas.')
  .describe('The exact playlistItemId returned by list-playlist-items for this entry.')

/**
 * Accepts a playlist and the individual entries selected for removal.
 *
 * @remarks
 * The handler normalizes the playlist reference and processes repeated item IDs only once,
 * in the order of their first occurrence.
 *
 * @example
 * ```json
 * { "playlist": "PLstudy", "playlistItemIds": ["item-C", "item-B"] }
 * ```
 */
export const removeVideosFromPlaylistInputSchema = z.strictObject({
  playlist: z.string().describe('ID or URL of a playlist created by the selected channel.'),
  playlistItemIds: z
    .array(playlistItemIdSchema)
    .min(1, 'Provide at least one playlist item ID.')
    .describe('Playlist entries to remove. Each distinct item ID is processed once.'),
})

/**
 * Validated arguments for removing entries from one playlist.
 *
 * @useDeclaredType
 */
export type RemoveVideosFromPlaylistInput = z.output<typeof removeVideosFromPlaylistInputSchema>
