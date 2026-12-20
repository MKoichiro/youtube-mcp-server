import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { MAX_CHANNEL_INPUTS } from '#src/tools/channelBatch/inputFields'
import { subscriberSchema, subscriptionSchema } from '#src/tools/subscriptions/subscriptionSchema'

/**
 * Reports the subscription status for each original input. Only a positive match carries a
 * subscription. A failed lookup retains the channel ID if it was known.
 *
 * @example
 * ```json
 * {
 *   "activeChannelId": "UC0123456789012345678901",
 *   "subscriber": null,
 *   "results": [
 *     {
 *       "input": "@walk", "channelId": "UCabcdefghijklmnopqrstuv", "status": "subscribed",
 *       "subscription": {
 *         "subscriptionId": "sub-1", "channelId": "UCabcdefghijklmnopqrstuv",
 *         "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
 *         "channelTitle": "Walks", "thumbnails": {}, "subscribedAt": null,
 *         "totalItemCount": null, "hasNewContent": null, "activityType": null
 *       },
 *       "error": null
 *     },
 *     {
 *       "input": "@travel", "channelId": "UC0123456789012345678902", "status": "notSubscribed",
 *       "subscription": null, "error": null
 *     },
 *     {
 *       "input": "@unknown", "channelId": null, "status": "unknown", "subscription": null,
 *       "error": { "code": 3235, "message": "Channel not found. Check the channel ID, handle, or URL." }
 *     }
 *   ]
 * }
 * ```
 */
export const checkMySubscriptionsOutputSchema = z
  .strictObject({
    activeChannelId: z.string().regex(CHANNEL_ID_REGEX).describe('Selected subscriber channel ID.'),
    subscriber: subscriberSchema
      .nullable()
      .describe('First available display information for the selected subscriber.'),
    results: z
      .array(
        z.discriminatedUnion('status', [
          z
            .strictObject({
              input: z.string(),
              channelId: z.string().regex(CHANNEL_ID_REGEX),
              status: z.literal('subscribed'),
              subscription: subscriptionSchema,
              error: z.null(),
            })
            .refine((row) => row.channelId === row.subscription.channelId, {
              path: ['subscription', 'channelId'],
              error: 'The subscription must refer to the same channel as the result.',
            }),
          z.strictObject({
            input: z.string(),
            channelId: z.string().regex(CHANNEL_ID_REGEX),
            status: z
              .literal('notSubscribed')
              .describe('Channel verified and no subscription found.'),
            subscription: z.null(),
            error: z.null(),
          }),
          z.strictObject({
            input: z.string(),
            channelId: z.string().regex(CHANNEL_ID_REGEX).nullable(),
            status: z
              .literal('unknown')
              .describe('Channel or subscription status could not be verified.'),
            subscription: z.null(),
            error: z.strictObject({ code: z.int(), message: z.string() }),
          }),
        ]),
      )
      .min(1)
      .max(MAX_CHANNEL_INPUTS)
      .describe('One check per original input, including duplicates, in input order.'),
  })
  .refine(
    ({ subscriber, results }) =>
      subscriber === null || results.some((row) => row.status === 'subscribed'),
    {
      path: ['subscriber'],
      error: 'Subscriber details require a verified subscription.',
    },
  )

/**
 * Subscription checks for the selected channel, including partial results.
 *
 * @useDeclaredType
 */
export type CheckMySubscriptionsResult = z.output<typeof checkMySubscriptionsOutputSchema>
