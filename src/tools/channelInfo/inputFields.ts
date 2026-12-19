import { z } from 'zod'

import {
  DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS,
  descriptionMaxCharsSchema,
} from '#src/tools/channelDescription/descriptionMaxChars'

/**
 * Optional settings shared by both channel detail tools.
 *
 * @example
 * ```ts
 * channelInfoInputFields.includeLocalizations.parse(true)
 * channelInfoInputFields.descriptionMaxChars.parse(500)
 * ```
 */
export const channelInfoInputFields = {
  includeLocalizations: z
    .boolean()
    .describe('Include all available translations alongside the original text. Defaults to false.')
    .exactOptional(),
  descriptionMaxChars: descriptionMaxCharsSchema,
}

/**
 * Resolves request-wide defaults before fetching any details.
 *
 * @param input - Validated settings. Omission selects the original text and a 500-character limit.
 * @returns The text limit for projection and the fields needed from YouTube.
 */
export const resolveChannelInfoOptions = (input: {
  readonly includeLocalizations?: boolean
  readonly descriptionMaxChars?: number
}) => {
  const descriptionMaxChars = input.descriptionMaxChars ?? DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS
  return {
    includeLocalizations: input.includeLocalizations ?? false,
    descriptionMaxChars,
    includeDescription: descriptionMaxChars !== 0,
  }
}
