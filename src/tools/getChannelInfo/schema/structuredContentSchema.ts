import { z } from 'zod'

import { MAX_CHANNEL_INPUTS } from '#src/tools/channelBatch/inputFields'
import { descriptionConstraints } from '#src/tools/channelDescription/outputFields'
import { channelInfoSchema } from '#src/tools/channelInfo/channelInfoSchema'

/**
 * An entry for each original reference, including duplicates and failed lookups.
 *
 * @example
 * ```json
 * {
 *   "results": [
 *     { "input": "@unknown", "result": null, "error": { "code": 3235, "message": "Channel not found. Check the channel ID, handle, or URL." } }
 *   ]
 * }
 * ```
 */
export const getChannelInfoOutputSchema = z.strictObject({
  results: z
    .array(
      z.union([
        z.strictObject({
          input: z.string(),
          result: channelInfoSchema
            .refine(
              ({ statistics }) =>
                statistics.hiddenSubscriberCount !== true || statistics.subscriberCount === null,
              {
                path: ['statistics', 'subscriberCount'],
                error: 'A hidden subscriber count must be null.',
              },
            )
            .meta(descriptionConstraints),
          error: z.null(),
        }),
        z.strictObject({
          input: z.string(),
          result: z.null(),
          error: z.strictObject({ code: z.int(), message: z.string() }),
        }),
      ]),
    )
    .min(1)
    .max(MAX_CHANNEL_INPUTS)
    .describe('One detail or error per input, in the original order.'),
})

/**
 * Public channel details or per-input errors, including partial results on execution failure.
 *
 * @useDeclaredType
 */
export type GetChannelInfoResult = z.output<typeof getChannelInfoOutputSchema>
