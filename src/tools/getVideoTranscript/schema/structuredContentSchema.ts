import { z } from 'zod'

import type { TranscriptPage } from '#src/tools/getVideoTranscript/transcriptPage'

import { noMatchingSubtitlesSchema } from './noMatchingSubtitlesSchema.ts'

/**
 * Validates a nonnegative time in seconds from the start of the video.
 *
 * @example
 * ```ts
 * seconds.parse(2.5)
 * ```
 */
const seconds = z.number().nonnegative().describe('Seconds from the start of the video.')
/**
 * Validates the marker included on every fragment of a split segment.
 *
 * @example
 * ```ts
 * partial.parse(true)
 * ```
 */
const partial = z.literal(true).describe('Present on every fragment of a split segment.')

/**
 * Validates a complete transcript segment whose WebVTT fields were parsed successfully.
 *
 * @example
 * ```ts
 * segmentSchema.parse({ startSeconds: 0, endSeconds: 2.5, text: 'Hello' })
 * ```
 */
const segmentSchema = z.strictObject({
  startSeconds: seconds,
  endSeconds: seconds,
  text: z.string(),
})

/**
 * Validates a segment with a parsing or timing error. Fields that could be read are preserved.
 *
 * @example
 * ```ts
 * segmentWithErrorSchema.parse({
 *   startSeconds: null, endSeconds: 2.5, text: 'Hello', error: { message: 'Invalid start time' },
 * })
 * ```
 */
const segmentWithErrorSchema = z.strictObject({
  startSeconds: seconds.nullable(),
  endSeconds: seconds.nullable(),
  text: z.string().nullable(),
  error: z.strictObject({ message: z.string() }),
})

/**
 * Validates a transcript page. Both intermediate and terminal pages carry the same five fields.
 *
 * @example
 * ```ts
 * transcriptPageSchema.parse({
 *   videoId: 'dQw4w9WgXcQ', language: 'en', subtitleType: 'manual',
 *   segments: [{ startSeconds: 0, endSeconds: 2.5, text: 'Hello' }],
 *   nextCursor: 'cursor-for-next-page',
 * })
 * ```
 *
 * @example
 * ```ts
 * transcriptPageSchema.parse({
 *   videoId: 'dQw4w9WgXcQ', language: 'en', subtitleType: 'manual', segments: [], nextCursor: null,
 * })
 * ```
 */
export const transcriptPageSchema = z.strictObject({
  videoId: z.string().describe('The normalized YouTube video ID.'),
  language: z.string().nullable().describe('Subtitle language, or null when unknown.'),
  subtitleType: z
    .enum(['manual', 'automatic'])
    .describe('Uploader-provided or auto-generated subtitles.'),
  segments: z.array(
    z.union([
      segmentSchema,
      segmentWithErrorSchema,
      segmentSchema.extend({ partial }),
      segmentWithErrorSchema.extend({ text: z.string(), partial }),
    ]),
  ),
  nextCursor: z.string().nullable().describe('Cursor for the next page, or null on the last page.'),
}) satisfies z.ZodType<TranscriptPage>

/**
 * Validates either a transcript page or the complete list accompanying a no-match error.
 *
 * @example
 * ```json
 * { "videoId": "dQw4w9WgXcQ", "language": "en", "subtitleType": "manual", "segments": [], "nextCursor": null }
 * ```
 *
 * @example
 * ```json
 * {
 *   "videoId": "dQw4w9WgXcQ",
 *   "error": { "code": 3119, "message": "No downloadable subtitles match the requested criteria." },
 *   "subtitles": [
 *     { "language": "ja", "subtitleType": "manual", "status": "candidate", "unavailableReason": null }
 *   ]
 * }
 * ```
 */
export const getVideoTranscriptOutputSchema = z.union([
  transcriptPageSchema,
  noMatchingSubtitlesSchema,
])
