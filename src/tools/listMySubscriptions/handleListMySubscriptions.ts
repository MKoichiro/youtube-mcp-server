import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { projectSubscriber } from '#src/tools/subscriptions/projectSubscriber'
import { projectSubscription } from '#src/tools/subscriptions/projectSubscription'
import { fetchSubscriptionsPage } from '#src/youtubeDataApi/subscriptions/fetchSubscriptionsPage'

import { resolveSubscriptionPageRequest } from './resolveSubscriptionPageRequest.ts'
import type { ListMySubscriptionsInput } from './schema/inputSchema.ts'
import {
  type ListMySubscriptionsPage,
  SUBSCRIPTION_LISTING_LIMIT,
} from './schema/structuredContentSchema.ts'
import { encodeSubscriptionCursor } from './subscriptionCursorCodec.ts'

/**
 * Reads exactly one page for the selected subscriber and verifies the selection before release.
 *
 * @param input - Validated first-page settings or the previous cursor alone.
 * @param getActiveChannelClient - Provides read access and the selection check for this request.
 * @param signal - Cancels authorization, page retrieval and the final selection check.
 * @returns A promise resolving to a complete page, or a cursor, authorization, request or
 * validation failure without subscription data.
 * @throws The caller's abort reason on cancellation.
 */
export const handleListMySubscriptions = async (
  input: ListMySubscriptionsInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListMySubscriptionsPage>> => {
  signal.throwIfAborted()
  const resolved = resolveSubscriptionPageRequest(input)
  if (!resolved.ok) {
    return resolved
  }
  const { order, pageSize, descriptionMaxChars, cursorChannelId, pageToken } = resolved.data
  const active = await getActiveChannelClient('read', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }
  const { channelId, youtubeClient, confirmStillActive } = active.data
  if (cursorChannelId !== undefined && cursorChannelId !== channelId) {
    return failure(EN.INPUT_INVALID_SUBSCRIPTION_CURSOR)
  }

  const page = await fetchSubscriptionsPage(
    {
      kind: 'list',
      activeChannelId: channelId,
      order,
      pageSize,
      includeDescription: descriptionMaxChars !== 0,
      ...(pageToken === undefined ? {} : { pageToken }),
    },
    youtubeClient,
    signal,
  )
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const { items, pageInfo, nextPageToken } = page.data
  const subscriptions: ListMySubscriptionsPage['subscriptions'] = []
  let subscriber: ListMySubscriptionsPage['subscriber'] = null
  for (const { subscription } of items) {
    // A listing cannot silently omit a malformed row or return a partial page.
    if (!subscription.ok) {
      return subscription
    }
    subscriber ??= projectSubscriber(subscription.data.subscriberSnippet, descriptionMaxChars)
    subscriptions.push(projectSubscription(subscription.data, descriptionMaxChars))
  }
  const result: ListMySubscriptionsPage = {
    activeChannelId: channelId,
    subscriber,
    subscriptions,
    pageInfo,
    exceedsListingLimit:
      pageInfo.totalResults === null ? null : pageInfo.totalResults > SUBSCRIPTION_LISTING_LIMIT,
    nextCursor:
      nextPageToken === null
        ? null
        : encodeSubscriptionCursor({
            version: 1,
            tool: 'list-my-subscriptions',
            channelId,
            order,
            pageSize,
            descriptionMaxChars,
            pageToken: nextPageToken,
          }),
  }
  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  return confirmed.ok ? success(result) : confirmed
}
