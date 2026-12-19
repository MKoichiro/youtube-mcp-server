import { z } from 'zod'

/** Maximum number of inputs, counting duplicates and unsupported references. */
export const MAX_CHANNEL_INPUTS = 50

/** Maximum number of distinct handles after local normalization. */
export const MAX_CHANNEL_HANDLES = 10

/**
 * Validates the array shared by public details and subscription checks.
 * Each string is resolved separately so an unsupported reference cannot hide other results.
 *
 * @example
 * ```json
 * ["@walk", "https://www.youtube.com/@walk/videos"]
 * ```
 */
export const channelsSchema = z
  .array(z.string())
  .min(1)
  .max(MAX_CHANNEL_INPUTS)
  .describe(
    `Pass 1 to ${MAX_CHANNEL_INPUTS} channel IDs, @handles or channel URLs, including duplicates. ` +
      `Use at most ${MAX_CHANNEL_HANDLES} distinct handles per call.`,
  )
