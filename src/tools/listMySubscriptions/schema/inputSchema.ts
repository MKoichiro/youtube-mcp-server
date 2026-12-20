import { z } from 'zod'

import { descriptionMaxCharsSchema } from '#src/tools/channelDescription/descriptionMaxChars'

/** Maximum number of subscriptions requested by default. */
export const DEFAULT_SUBSCRIPTION_PAGE_SIZE = 50

/**
 * First-page settings, all optional.
 *
 * @example
 * ```json
 * { "order": "activity", "pageSize": 20, "descriptionMaxChars": 0 }
 * ```
 */
export const firstSubscriptionPageInputSchema = z.strictObject({
  order: z
    .enum(['relevance', 'alphabetical', 'activity'])
    .describe('First page only. Defaults to relevance. Activity sorts by channel activity.')
    .exactOptional(),
  pageSize: z
    .int()
    .min(1)
    .max(50)
    .describe(
      `Maximum results per page. First page only. Defaults to ${DEFAULT_SUBSCRIPTION_PAGE_SIZE}.`,
    )
    .exactOptional(),
  descriptionMaxChars: descriptionMaxCharsSchema,
})

/** A continuation carries all three original settings and only accepts the cursor. */
export type ListMySubscriptionsInput =
  | (z.output<typeof firstSubscriptionPageInputSchema> & { readonly cursor?: never })
  | ({ readonly cursor: string } & {
      readonly [K in keyof typeof firstSubscriptionPageInputSchema.shape]?: never
    })

/**
 * Accepts first-page settings or a continuation on its own.
 *
 * @example
 * ```json
 * { "order": "alphabetical", "pageSize": 10 }
 * ```
 *
 * @example
 * ```json
 * { "cursor": "previous-subscription-cursor" }
 * ```
 */
export const listMySubscriptionsInputSchema = firstSubscriptionPageInputSchema
  .extend({
    cursor: z
      .string()
      .describe('Pass only the previous nextCursor to continue for the same channel.')
      .exactOptional(),
  })
  .refine(
    (input): input is ListMySubscriptionsInput =>
      input.cursor === undefined || Object.keys(input).length === 1,
    { error: 'Pass cursor alone to continue listing subscriptions.' },
  )
  .meta({
    if: { required: ['cursor'] },
    then: { maxProperties: 1 },
  })
