import { z } from 'zod'

import { normalizeSubtitleLanguage } from '#src/ytDlp/subtitles/subtitleLanguage'

const commonFields = {
  language: z
    .string()
    .refine((value) => normalizeSubtitleLanguage(value) === value)
    .nullable()
    .describe('Canonical subtitle language tag, or null when unknown.'),
  subtitleType: z
    .enum(['manual', 'automatic'])
    .describe('Uploader-provided or auto-generated subtitles.'),
}

/**
 * Validates one public subtitle row without download URLs, headers, or source tags.
 *
 * @example
 * ```json
 * {"language":"en","subtitleType":"automatic","status":"candidate","unavailableReason":null}
 * ```
 *
 * @example
 * ```json
 * {"language":"fr","subtitleType":"manual","status":"unavailable","unavailableReason":"noSupportedFormat"}
 * ```
 */
export const subtitleRowSchema = z.discriminatedUnion('status', [
  z.strictObject({
    ...commonFields,
    status: z.literal('candidate'),
    unavailableReason: z.null(),
  }),
  z.strictObject({
    ...commonFields,
    status: z.literal('unavailable'),
    unavailableReason: z.enum(['noSupportedFormat', 'missingDownloadUrl']),
  }),
])

/**
 * Public description shared by the subtitle list and the no-match response.
 *
 * @useDeclaredType
 */
export type SubtitleRow = z.output<typeof subtitleRowSchema>
