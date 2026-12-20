import { searchResultUrl } from '#src/searchResult'
import { projectChannelDescription } from '#src/tools/channelDescription/projectChannelDescription'
import type { SubscriptionMetadata } from '#src/youtubeDataApi/subscriptions/parseSubscriptionsPage'

import type { Subscription } from './subscriptionSchema.ts'

/**
 * Projects the destination and relationship without duplicating subscriber details.
 *
 * @param row - One verified subscription in API order.
 * @param descriptionMaxChars - Limit for this description, zero to omit or minus one for full text.
 * @returns The shared subscription output, with null for unavailable or unrecognized display values.
 */
export const projectSubscription = (
  row: SubscriptionMetadata,
  descriptionMaxChars: number,
): Subscription => {
  const { id, snippet, contentDetails } = row
  const { channelId } = snippet.resourceId
  const count = contentDetails?.newItemCount
  const activity = contentDetails?.activityType
  return {
    subscriptionId: id,
    channelId,
    channelUrl: searchResultUrl('channel', channelId),
    channelTitle: snippet.title ?? null,
    ...projectChannelDescription(snippet.description, descriptionMaxChars),
    thumbnails: snippet.thumbnails ?? {},
    subscribedAt: snippet.publishedAt ?? null,
    totalItemCount: contentDetails?.totalItemCount ?? null,
    hasNewContent: count === 0 || count === 1 ? count === 1 : null,
    activityType: activity === 'all' || activity === 'uploads' ? activity : null,
  }
}
