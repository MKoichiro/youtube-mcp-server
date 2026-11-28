import { z } from 'zod'

/** Minimum number of input references per call. */
export const MIN_VIDEO_INPUTS = 1

/**
 * Maximum number of input references per call, including duplicates. This application limit bounds
 * response size.
 */
export const MAX_VIDEO_INPUTS = 50

/**
 * Defaults used when neither the per-video settings nor the global settings specify a value.
 *
 * @remarks
 * The preferred language is omitted from the API request unless supplied.
 */
export const GET_VIDEO_INFO_DEFAULTS = {
  DEFAULT_DESCRIPTION_MAX_CHARS: 500,
  TAGS: false,
} as const

/**
 * Validates optional per-video overrides. Unknown keys are rejected and omitted values inherit
 * global settings.
 *
 * @example
 * ```ts
 * videoLocalOptionsSchema.parse({ descriptionMaxChars: 80, tags: true })
 * ```
 */
export const videoLocalOptionsSchema = z.strictObject({
  descriptionMaxChars: z
    .int()
    .min(-1)
    .optional()
    .describe(
      `Maximum number of description characters to return. Defaults to ${GET_VIDEO_INFO_DEFAULTS.DEFAULT_DESCRIPTION_MAX_CHARS}. ` +
        'Use -1 for the full text, or 0 to omit description and descriptionTruncated.',
    ),
  tags: z
    .boolean()
    .optional()
    .describe(`Whether to return tags. Defaults to ${GET_VIDEO_INFO_DEFAULTS.TAGS}.`),
})

/**
 * Checks the syntax of a BCP 47 tag without restricting it to languages supported by YouTube.
 *
 * @remarks
 * The original string is forwarded to the API.
 *
 * @param value - Language tag to validate.
 * @returns True if the tag is syntactically valid.
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/i18nLanguages#snippet.hl}
 */
const isLanguageTag = (value: string): boolean => {
  try {
    Intl.getCanonicalLocales(value)
    return true
  } catch {
    // A malformed string tag causes Intl to throw a RangeError.
    return false
  }
}

/**
 * Validates request-wide settings and the optional preferred language. Unknown keys are rejected.
 *
 * @example
 * ```ts
 * videoGlobalOptionsSchema.parse({ language: 'en', tags: false })
 * ```
 */
export const videoGlobalOptionsSchema = videoLocalOptionsSchema.extend({
  language: z
    .string()
    .refine(isLanguageTag, {
      error: 'Expected a BCP 47 language tag such as ja, en-GB, or zh-TW',
    })
    .optional()
    .describe(
      'Preferred language for titles and descriptions, as a BCP 47 language tag ' +
        'such as ja, en-GB, or zh-TW. Videos without that translation return their ' +
        'default-language text.',
    ),
})

/**
 * Validates the argument object for `get-video-info`. Even a single video must appear in the videos array.
 *
 * @remarks
 * The SDK checks reference types and rejects unknown keys. The handler checks each string, including
 * empty strings, as a possible URL or ID.
 *
 * @example
 * ```ts
 * getVideoInfoInputSchema.parse({ videos: [{ video: 'dQw4w9WgXcQ' }] })
 * ```
 */
export const getVideoInfoInputSchema = z.strictObject({
  videos: z
    .array(
      z.strictObject({
        video: z
          .string()
          .describe(
            'An 11-character YouTube video ID or a supported watch, Shorts, live, embed, ' +
              'legacy /v/, or youtu.be URL. Mobile watch URLs, YouTube Music watch URLs, ' +
              'and youtube-nocookie.com embed URLs are also supported.',
          ),
        localOptions: videoLocalOptionsSchema
          .optional()
          .describe('Options for this video. Each one overrides the same option in globalOptions.'),
      }),
    )
    .min(MIN_VIDEO_INPUTS)
    .max(MAX_VIDEO_INPUTS)
    .describe(
      `Videos to look up, from ${MIN_VIDEO_INPUTS} to ${MAX_VIDEO_INPUTS} per call. ` +
        'Use an array even for a single video.',
    ),
  globalOptions: videoGlobalOptionsSchema
    .optional()
    .describe('Options for all videos, unless overridden by localOptions.'),
})

/**
 * Validated per-video overrides.
 *
 * @useDeclaredType
 */
export type VideoLocalOptions = z.infer<typeof videoLocalOptionsSchema>

/**
 * Validated request-wide video settings.
 *
 * @useDeclaredType
 */
export type VideoGlobalOptions = z.infer<typeof videoGlobalOptionsSchema>

/**
 * Validated arguments to `get-video-info`.
 *
 * @useDeclaredType
 */
export type GetVideoInfoInput = z.infer<typeof getVideoInfoInputSchema>
