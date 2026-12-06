import { z } from 'zod'

import { createPlaylistItemIdSchema } from '#src/tools/createPlaylistItemIdSchema'

/**
 * Accepts one playlist entry and its one-based destination in the full playlist.
 * The handler normalizes the playlist reference and checks the position against the item count.
 *
 * @example
 * ```json
 * { "playlist": "PLstudy", "playlistItemId": "item-B", "playlistPosition": 2 }
 * ```
 */
export const movePlaylistItemInputSchema = z.strictObject({
  playlist: z.string().describe('ID or URL of a playlist created by the selected channel.'),
  playlistItemId: createPlaylistItemIdSchema('Provide one playlist item ID, without commas.'),
  playlistPosition: z
    .int()
    .min(1, 'The playlist position must be at least 1.')
    .describe('One-based destination in the full playlist. The first position is 1.'),
})

/**
 * Validated arguments for moving one playlist entry.
 *
 * @useDeclaredType
 */
export type MovePlaylistItemInput = z.output<typeof movePlaylistItemInputSchema>
