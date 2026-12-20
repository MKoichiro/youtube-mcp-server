import { z } from 'zod'

import { channelsSchema } from '#src/tools/channelBatch/inputFields'
import { descriptionMaxCharsSchema } from '#src/tools/channelDescription/descriptionMaxChars'

/**
 * Checks the selected channel's subscriptions to the supplied channels.
 *
 * @example
 * ```json
 * { "channels": ["@walk", "UCabcdefghijklmnopqrstuv"], "descriptionMaxChars": 0 }
 * ```
 */
export const checkMySubscriptionsInputSchema = z.strictObject({
  channels: channelsSchema,
  descriptionMaxChars: descriptionMaxCharsSchema,
})

/**
 * Validated arguments for check-my-subscriptions.
 *
 * @useDeclaredType
 */
export type CheckMySubscriptionsInput = z.output<typeof checkMySubscriptionsInputSchema>
