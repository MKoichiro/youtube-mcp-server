import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { searchResultUrl } from '#src/searchResult'
import {
  descriptionConstraints,
  descriptionFields,
  hasValidDescription,
} from '#src/tools/channelDescription/outputFields'
import { channelInfoSchema } from '#src/tools/channelInfo/channelInfoSchema'

/**
 * Display information for the selected subscriber, shared once per result.
 *
 * @example
 * ```json
 * { "title": "Personal", "thumbnails": {}, "description": null, "descriptionTruncated": false }
 * ```
 */
export const subscriberSchema = z
  .strictObject({
    title: z.string().nullable(),
    ...descriptionFields,
    thumbnails: channelInfoSchema.shape.thumbnails,
  })
  .refine(hasValidDescription)
  .meta(descriptionConstraints)

/**
 * A subscription shared by the listing and targeted checks. The channel ID identifies
 * the destination and the subscription ID identifies the relationship.
 *
 * @example
 * ```json
 * {
 *   "subscriptionId": "subscription-1", "channelId": "UCabcdefghijklmnopqrstuv",
 *   "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
 *   "channelTitle": "Walks", "thumbnails": {}, "subscribedAt": "2025-03-01T12:00:00Z",
 *   "totalItemCount": 360, "hasNewContent": true, "activityType": "all"
 * }
 * ```
 */
export const subscriptionSchema = z
  .strictObject({
    subscriptionId: z.string().min(1).describe('ID of this subscription.'),
    channelId: z.string().regex(CHANNEL_ID_REGEX).describe('ID of the subscribed channel.'),
    channelUrl: z.string().min(1),
    channelTitle: z.string().nullable(),
    ...descriptionFields,
    thumbnails: channelInfoSchema.shape.thumbnails,
    subscribedAt: z.iso.datetime({ offset: true }).nullable().describe('Time of subscription.'),
    totalItemCount: z
      .int()
      .nonnegative()
      .nullable()
      .describe('Approximate content count for the subscribed channel.'),
    hasNewContent: z
      .boolean()
      .nullable()
      .describe('Whether YouTube reports new content. Null when unknown.'),
    activityType: z
      .enum(['all', 'uploads'])
      .nullable()
      .describe('All public activity or uploads only.'),
  })
  .refine(hasValidDescription)
  .refine(({ channelId, channelUrl }) => channelUrl === searchResultUrl('channel', channelId), {
    path: ['channelUrl'],
    error: 'The channel URL must match the subscribed channel ID.',
  })
  .meta(descriptionConstraints)

/**
 * Subscriber display fields, excluding the separately returned active channel ID.
 *
 * @useDeclaredType
 */
export type Subscriber = z.output<typeof subscriberSchema>

/**
 * Display fields for one subscription.
 *
 * @useDeclaredType
 */
export type Subscription = z.output<typeof subscriptionSchema>
