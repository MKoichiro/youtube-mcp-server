import { z } from 'zod'

import { channelsSchema } from '#src/tools/channelBatch/inputFields'
import { channelInfoInputFields } from '#src/tools/channelInfo/inputFields'

/**
 * Validates a public channel lookup with one set of options for every input.
 *
 * @example
 * ```json
 * { "channels": ["@walk"], "includeLocalizations": true, "descriptionMaxChars": 120 }
 * ```
 */
export const getChannelInfoInputSchema = z.strictObject({
  channels: channelsSchema,
  ...channelInfoInputFields,
})

/**
 * Validated arguments for get-channel-info.
 *
 * @useDeclaredType
 */
export type GetChannelInfoInput = z.output<typeof getChannelInfoInputSchema>
