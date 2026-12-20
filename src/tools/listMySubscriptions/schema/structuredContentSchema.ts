import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { subscriberSchema, subscriptionSchema } from '#src/tools/subscriptions/subscriptionSchema'

/** Maximum number of subscriptions accessible through one listing order. */
export const SUBSCRIPTION_LISTING_LIMIT = 1_000

/**
 * One listing page. The reported total and availability of a next page are independent.
 *
 * @example
 * ```json
 * {
 *   "activeChannelId": "UC0123456789012345678901", "subscriber": null,
 *   "subscriptions": [], "pageInfo": { "totalResults": 0, "resultsPerPage": 0 },
 *   "exceedsListingLimit": false, "nextCursor": null
 * }
 * ```
 */
export const listMySubscriptionsOutputSchema = z.strictObject({
  activeChannelId: z
    .string()
    .regex(CHANNEL_ID_REGEX)
    .describe('Selected subscriber channel ID, even on an empty page.'),
  subscriber: subscriberSchema
    .nullable()
    .describe('First available display information for the selected channel on this page.'),
  subscriptions: z
    .array(subscriptionSchema)
    .describe('Subscriptions in YouTube order for this page.'),
  pageInfo: z.strictObject({
    totalResults: z
      .int()
      .nonnegative()
      .nullable()
      .describe('Total subscriptions reported by YouTube, if available.'),
    resultsPerPage: z
      .int()
      .nonnegative()
      .nullable()
      .describe('Number of results on this page reported by YouTube, if available.'),
  }),
  exceedsListingLimit: z
    .boolean()
    .nullable()
    .describe(
      `Whether the reported total exceeds the ${SUBSCRIPTION_LISTING_LIMIT}-subscription listing limit. Null when unknown.`,
    ),
  nextCursor: z
    .string()
    .min(1)
    .nullable()
    .describe(
      'Pass as cursor to continue. Null means no further page is available, even if the total exceeds the listing limit.',
    ),
})

/**
 * One verified page returned by list-my-subscriptions.
 *
 * @useDeclaredType
 */
export type ListMySubscriptionsPage = z.output<typeof listMySubscriptionsOutputSchema>
