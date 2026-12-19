import { z } from 'zod'

import { channelInfoInputFields } from '#src/tools/channelInfo/inputFields'

/**
 * Accepts display settings only. The active authorization selects the channel.
 *
 * @example
 * ```json
 * {}
 * ```
 *
 * @example
 * ```json
 * { "includeLocalizations": true, "descriptionMaxChars": -1 }
 * ```
 */
export const getMyChannelInfoInputSchema = z.strictObject(channelInfoInputFields)

/**
 * Validated arguments for get-my-channel-info.
 *
 * @useDeclaredType
 */
export type GetMyChannelInfoInput = z.output<typeof getMyChannelInfoInputSchema>
