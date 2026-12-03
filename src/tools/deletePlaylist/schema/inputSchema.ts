import { z } from 'zod'

/**
 * Accepts one playlist reference for deletion.
 * The handler normalizes the reference before checking ownership.
 *
 * @example
 * ```json
 * { "playlist": "PLstudy" }
 * ```
 *
 * @example
 * ```json
 * { "playlist": "https://www.youtube.com/playlist?list=PLstudy" }
 * ```
 */
export const deletePlaylistInputSchema = z.strictObject({
  playlist: z.string().describe('ID or URL of a playlist created by the selected channel.'),
})

/**
 * Validated arguments for deleting one playlist.
 *
 * @useDeclaredType
 */
export type DeletePlaylistInput = z.output<typeof deletePlaylistInputSchema>
