import { z } from 'zod'

import { subtitleRowSchema } from '#src/tools/videoSubtitles/subtitleRowSchema'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * Validates all confirmed subtitles for one video, including unavailable tracks.
 *
 * @example
 * ```json
 * {
 *   "videoId": "dQw4w9WgXcQ",
 *   "subtitles": [
 *     { "language": "en", "subtitleType": "automatic", "status": "candidate", "unavailableReason": null },
 *     { "language": "ja", "subtitleType": "manual", "status": "unavailable", "unavailableReason": "missingDownloadUrl" }
 *   ]
 * }
 * ```
 *
 * @example
 * ```json
 * { "videoId": "dQw4w9WgXcQ", "subtitles": [] }
 * ```
 */
export const listVideoSubtitlesOutputSchema = z.strictObject({
  videoId: z.string().regex(VIDEO_ID_REGEX).describe('The normalized YouTube video ID.'),
  subtitles: z.array(subtitleRowSchema).describe('All subtitles, or an empty array if none exist.'),
})

/**
 * Complete subtitle listing without private download information or transcript text.
 *
 * @useDeclaredType
 */
export type ListVideoSubtitlesOutput = z.output<typeof listVideoSubtitlesOutputSchema>
