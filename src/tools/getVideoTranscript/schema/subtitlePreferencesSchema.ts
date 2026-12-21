import { z } from 'zod'

import { languageTagSchema } from '#src/tools/languageTagSchema'
import { normalizeSubtitleLanguage } from '#src/ytDlp/subtitles/subtitleLanguage'

/**
 * Validates optional preferences for the initial transcript request. Canonicalization
 * keeps the first occurrence of each tag and preserves overlapping preferences.
 *
 * @example
 * ```json
 * { "languages": ["EN-gb", "en-GB", "en"], "subtitleType": "manual" }
 * ```
 *
 * @example
 * ```json
 * {}
 * ```
 */
export const subtitlePreferencesSchema = z.strictObject({
  languages: z
    .array(
      languageTagSchema.refine((tag) => normalizeSubtitleLanguage(tag) !== null, {
        error: 'Specify a known language instead of an undetermined language tag.',
      }),
    )
    .min(1)
    .transform((tags) => Intl.getCanonicalLocales(tags))
    .describe('Preferred subtitle languages in order, such as en-GB followed by en.')
    .exactOptional(),
  subtitleType: z
    .enum(['manual', 'automatic'])
    .describe('Restrict all preferences to uploader-provided or auto-generated subtitles.')
    .exactOptional(),
})

/**
 * Validated language preferences and the optional restriction on subtitle kind.
 *
 * @useDeclaredType
 */
export type SubtitlePreferences = z.output<typeof subtitlePreferencesSchema>
