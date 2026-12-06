import { z } from 'zod'

/**
 * Validates one playlist entry ID and preserves the exact value for the API lookup.
 *
 * @param commaMessage - Guidance for a comma-separated value in the tool's input field.
 * @returns A string schema that rejects empty IDs, surrounding whitespace, and commas.
 *
 * @example
 * ```ts
 * const itemId = createPlaylistItemIdSchema('Provide one playlist item ID, without commas.')
 * itemId.parse('item.C_12-xy')
 * ```
 */
export const createPlaylistItemIdSchema = (commaMessage: string) =>
  z
    .string()
    .min(1, { error: 'The playlist item ID must not be empty.', abort: true })
    .regex(/^\S/u, 'The playlist item ID must not start with whitespace.')
    .regex(/\S$/u, 'The playlist item ID must not end with whitespace.')
    .regex(/^[^,]*$/u, commaMessage)
    .describe('The exact playlistItemId returned by list-playlist-items for this entry.')
