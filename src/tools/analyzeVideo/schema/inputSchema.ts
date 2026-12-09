import { z } from 'zod'

import { MEDIA_RESOLUTIONS } from '#src/videoAnalysis'

/** Largest frames per second that Gemini documents for video input. */
const MAX_FPS = 24

/**
 * Validates frames per second within the range that Gemini documents. The input and output schemas
 * add their own descriptions.
 *
 * @example
 * ```ts
 * fpsSchema.parse(2)
 * ```
 */
export const fpsSchema = z.number().positive().max(MAX_FPS)

/**
 * Accepts one video, a question about it, and optional range and sampling settings.
 *
 * @remarks
 * The SDK checks each key on its own. The handler normalizes the video reference, including an empty
 * string, and checks the range against the video length.
 *
 * @example
 * Analyze from the start of the video with the Gemini defaults.
 * ```json
 * { "video": "dQw4w9WgXcQ", "question": "When does the architecture diagram appear?" }
 * ```
 *
 * @example
 * Analyze from 10 to 25 minutes at two frames per second and high resolution.
 * ```json
 * { "video": "https://youtu.be/dQw4w9WgXcQ", "question": "What does the slide show?", "startSeconds": 600, "endSeconds": 1500, "fps": 2, "mediaResolution": "high" }
 * ```
 */
export const analyzeVideoInputSchema = z.strictObject({
  video: z.string().describe('A YouTube video ID or supported video URL of a public video.'),
  question: z
    .string()
    .regex(/\S/u, 'The question must contain a non-whitespace character.')
    .describe('Question about what is shown or heard in the video.'),
  startSeconds: z
    .number()
    .nonnegative()
    .describe('Seconds from the start of the video where analysis begins. Defaults to 0.')
    .exactOptional(),
  endSeconds: z
    .number()
    .positive()
    .describe(
      'Seconds from the start of the video where analysis ends. Defaults to the end of the video. ' +
        'Analysis may end earlier; see analyzedRange in the result.',
    )
    .exactOptional(),
  fps: fpsSchema
    .describe(`Frames per second to sample, up to ${MAX_FPS}. Omit to use the Gemini default.`)
    .exactOptional(),
  mediaResolution: z
    .enum(MEDIA_RESOLUTIONS)
    .describe('Gemini media resolution for each frame. Omit to use the Gemini default.')
    .exactOptional(),
})

/**
 * Validated arguments for analyzing one video.
 *
 * @useDeclaredType
 */
export type AnalyzeVideoInput = z.output<typeof analyzeVideoInputSchema>
