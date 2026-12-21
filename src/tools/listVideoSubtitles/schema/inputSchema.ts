import { z } from 'zod'

/**
 * Accepts one video reference for a complete subtitle list.
 *
 * @example
 * ```json
 * { "video": "dQw4w9WgXcQ" }
 * ```
 */
export const listVideoSubtitlesInputSchema = z.strictObject({
  video: z.string().describe('A YouTube video ID or supported video URL.'),
})

/** Validated video reference for a subtitle listing. */
export type ListVideoSubtitlesInput = z.output<typeof listVideoSubtitlesInputSchema>
