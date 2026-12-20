import { projectChannelDescription } from '#src/tools/channelDescription/projectChannelDescription'
import type { SubscriptionMetadata } from '#src/youtubeDataApi/subscriptions/parseSubscriptionsPage'

import type { Subscriber } from './subscriptionSchema.ts'

/**
 * Selects the verified subscriber's display information. An ID alone leaves a later row
 * eligible to supply the first available display information.
 *
 * @param snippet - Subscriber fields from a verified subscription, absent when not returned.
 * @param descriptionMaxChars - Limit for the subscriber's description, zero to omit or minus one for all.
 * @returns The selected channel's display information, or null when no requested display value exists.
 */
export const projectSubscriber = (
  snippet: SubscriptionMetadata['subscriberSnippet'],
  descriptionMaxChars: number,
): Subscriber | null => {
  if (
    !snippet ||
    (snippet.title == null &&
      (descriptionMaxChars === 0 || snippet.description == null) &&
      Object.keys(snippet.thumbnails ?? {}).length === 0)
  ) {
    return null
  }
  return {
    title: snippet.title ?? null,
    ...projectChannelDescription(snippet.description, descriptionMaxChars),
    thumbnails: snippet.thumbnails ?? {},
  }
}
