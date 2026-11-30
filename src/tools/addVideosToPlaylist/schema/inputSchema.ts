import { z } from 'zod'

/**
 * Validates the destination and the list of video references for one playlist addition request.
 *
 * @remarks
 * The handler normalizes the destination and each video reference separately. Keeping the original
 * strings lets it report a failure at the input position of an invalid video.
 *
 * @example
 * ```json
 * { "playlist": "PLexample", "videos": ["01234567890", "https://youtu.be/abcdefghijk"] }
 * ```
 */
export const addVideosToPlaylistInputSchema = z.strictObject({
  playlist: z
    .string()
    .describe(
      'ID or URL of a playlist created by the selected channel, or of its Liked videos playlist.',
    ),
  videos: z
    .array(z.string().describe('A YouTube video ID or supported video URL.'))
    .min(1)
    .max(10)
    .describe(
      'Videos to add in input order. Each occurrence of a repeated video counts separately.',
    ),
})

/**
 * Validated arguments for adding videos to one playlist.
 *
 * @useDeclaredType
 */
export type AddVideosToPlaylistInput = z.output<typeof addVideosToPlaylistInputSchema>
