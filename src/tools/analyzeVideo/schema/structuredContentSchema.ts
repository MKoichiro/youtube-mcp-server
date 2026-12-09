import { z } from 'zod'

import { MEDIA_RESOLUTIONS } from '#src/videoAnalysis'

import { fpsSchema } from './inputSchema.ts'

/**
 * Validates a nonnegative time in seconds from the start of the original video.
 *
 * @example
 * ```ts
 * seconds.parse(760)
 * ```
 */
const seconds = z.number().nonnegative().describe('Seconds from the start of the original video.')

/**
 * Validates a start and end position in the original video.
 *
 * @example
 * ```ts
 * rangeSchema.parse({ startSeconds: 600, endSeconds: 1500 })
 * ```
 */
const rangeSchema = z.strictObject({ startSeconds: seconds, endSeconds: seconds })

/**
 * Returns the answer from Gemini with its supporting scenes, the analyzed range, and the settings
 * sent to Gemini.
 *
 * @remarks
 * Evidence times are returned as Gemini gave them and may fall outside analyzedRange. A null setting
 * means the request omitted it and Gemini used its default.
 *
 * @example
 * ```json
 * { "videoId": "dQw4w9WgXcQ", "answer": "The diagram appears at about 12:40.", "evidence": [{ "startSeconds": 760, "endSeconds": 795, "description": "A slide shows the server and client diagram." }], "analyzedRange": { "startSeconds": 600, "endSeconds": 1500 }, "videoDurationSeconds": 3600, "settings": { "fps": null, "mediaResolution": null, "model": "gemini-3.5-flash-lite" } }
 * ```
 */
export const analyzeVideoOutputSchema = z.strictObject({
  videoId: z.string().describe('The normalized YouTube video ID.'),
  answer: z.string().describe('Answer from Gemini, returned unchanged.'),
  evidence: z
    .array(
      rangeSchema.extend({
        description: z.string().describe('What is shown or heard in the scene.'),
      }),
    )
    .describe('Scenes that support the answer. Empty when Gemini cites none.'),
  analyzedRange: rangeSchema.describe('Part of the video sent to Gemini.'),
  videoDurationSeconds: seconds.describe('Video length in seconds.'),
  settings: z
    .strictObject({
      fps: fpsSchema.nullable().describe('Requested frames per second, or null when omitted.'),
      mediaResolution: z
        .enum(MEDIA_RESOLUTIONS)
        .nullable()
        .describe('Requested media resolution, or null when omitted.'),
      model: z.string().describe('Gemini model used for the request.'),
    })
    .describe('Settings sent to Gemini.'),
})

/**
 * Public result of analyzing one video.
 *
 * @useDeclaredType
 */
export type AnalyzeVideoResult = z.output<typeof analyzeVideoOutputSchema>
