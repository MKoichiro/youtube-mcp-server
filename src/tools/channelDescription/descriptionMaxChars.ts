import { z } from 'zod'

/** Default limit per channel description, including each translation. */
export const DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS = 500

/**
 * Selects a single limit shared by all descriptions in a request.
 *
 * @example
 * ```json
 * 120
 * ```
 */
export const descriptionMaxCharsSchema = z
  .int()
  .min(-1)
  .describe(
    `Limit each description to this many characters (default ${DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS}). ` +
      'Use -1 for full text or 0 to omit both description and descriptionTruncated.',
  )
  .exactOptional()
