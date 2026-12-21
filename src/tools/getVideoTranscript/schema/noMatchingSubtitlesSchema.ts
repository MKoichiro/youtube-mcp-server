import { z } from 'zod'

import { errorConfigs } from '#src/errors/errorConfigs'
import { subtitleRowSchema } from '#src/tools/videoSubtitles/subtitleRowSchema'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * Validates the complete list of alternatives attached to a transcript failure with code 3119.
 *
 * @example
 * ```json
 * {
 *   "videoId": "dQw4w9WgXcQ",
 *   "error": { "code": 3119, "message": "No downloadable subtitles match the requested criteria." },
 *   "subtitles": [
 *     { "language": "en", "subtitleType": "automatic", "status": "candidate", "unavailableReason": null },
 *     { "language": "fr", "subtitleType": "manual", "status": "unavailable", "unavailableReason": "noSupportedFormat" }
 *   ]
 * }
 * ```
 */
export const noMatchingSubtitlesSchema = z.strictObject({
  videoId: z.string().regex(VIDEO_ID_REGEX).describe('The normalized YouTube video ID.'),
  error: z.strictObject({
    code: z.literal(errorConfigs.TRANSCRIPT_NO_MATCHING_SUBTITLES.code),
    message: z.string(),
  }),
  subtitles: z
    .array(subtitleRowSchema)
    .min(1)
    .describe('All subtitles, including unavailable tracks.'),
})

/**
 * Failure data provided only when subtitles exist but none are downloadable under the preferences.
 *
 * @useDeclaredType
 */
export type NoMatchingSubtitles = z.output<typeof noMatchingSubtitlesSchema>
