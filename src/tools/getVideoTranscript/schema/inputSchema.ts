import { z } from 'zod'

import { type SubtitlePreferences, subtitlePreferencesSchema } from './subtitlePreferencesSchema.ts'

/** Validated arguments with a video on the first request or a cursor on a continuation. */
export type GetVideoTranscriptInput =
  | (SubtitlePreferences & { readonly video: string; readonly cursor?: never })
  | {
      readonly video?: never
      readonly languages?: never
      readonly subtitleType?: never
      readonly cursor: string
    }

/**
 * Accepts video with optional preferences for a first page, or cursor alone for a continuation.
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
 * ```json
 * { "video": "dQw4w9WgXcQ", "languages": ["en-GB", "en"], "subtitleType": "manual" }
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
    ...subtitlePreferencesSchema.shape,
    cursor: z
      .string()
      .describe('The nextCursor from the previous page, passed unchanged.')
      .exactOptional(),
  })
  .refine(
    (input): input is GetVideoTranscriptInput =>
      input.cursor !== undefined ? Object.keys(input).length === 1 : input.video !== undefined,
    {
      error: 'Pass video with optional languages and subtitleType, or pass cursor alone.',
    },
  )
  .meta({
    if: { required: ['cursor'] },
    then: { maxProperties: 1 },
    else: { required: ['video'] },
  })
