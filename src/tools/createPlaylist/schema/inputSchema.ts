import { z } from 'zod'

/**
 * Accepts the title, optional description, and visibility for a new playlist.
 *
 * @example
 * Create a private playlist with no description.
 * ```json
 * { "title": "Review" }
 * ```
 *
 * @example
 * Make the playlist accessible by link.
 * ```json
 * { "title": "Review", "description": "Watch again", "privacyStatus": "unlisted" }
 * ```
 */
export const createPlaylistInputSchema = z.strictObject({
  title: z
    .string()
    .regex(/\S/u, 'The playlist title must contain a non-whitespace character.')
    .describe('Playlist title, preserved as supplied.'),
  description: z
    .string()
    .describe('Playlist description, omitted unless supplied.')
    .exactOptional(),
  privacyStatus: z
    .enum(['private', 'unlisted', 'public'])
    .default('private')
    .describe('Playlist visibility. Defaults to private.'),
})

/**
 * Validated creation arguments with the default visibility applied.
 *
 * @useDeclaredType
 */
export type CreatePlaylistInput = z.output<typeof createPlaylistInputSchema>
