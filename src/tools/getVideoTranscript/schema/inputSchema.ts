import { z } from 'zod'

/** Validated arguments with a video on the first request or a cursor on a continuation. */
export type GetVideoTranscriptInput =
  | { readonly video: string; readonly cursor?: never }
  | { readonly video?: never; readonly cursor: string }

/**
 * Accepts exactly one of video and cursor. Runtime refinement and JSON Schema property counts
 * enforce the same shape.
 *
 * @remarks
 * Empty strings reach the handler, which validates the video reference or decodes the cursor.
 *
 * @example
 * ```ts
 * getVideoTranscriptInputSchema.parse({ video: 'dQw4w9WgXcQ' })
 * ```
 *
 * @example
 * Continue with the exact nextCursor string returned by the previous page.
 * ```ts
 * getVideoTranscriptInputSchema.parse({ cursor: 'cursor-for-next-page' })
 * ```
 */
export const getVideoTranscriptInputSchema = z
  .strictObject({
    video: z
      .string()
      .describe('A YouTube video ID or supported video URL for the first page.')
      .exactOptional(),
    cursor: z
      .string()
      .describe('The nextCursor from the previous page, passed unchanged.')
      .exactOptional(),
  })
  .refine((input): input is GetVideoTranscriptInput => Object.keys(input).length === 1, {
    error: 'Provide exactly one of video or cursor.',
  })
  .meta({ minProperties: 1, maxProperties: 1 })
