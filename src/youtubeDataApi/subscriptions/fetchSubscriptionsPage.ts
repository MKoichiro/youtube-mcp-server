import type { youtube_v3 } from '@googleapis/youtube'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { parseSubscriptionsPage, type SubscriptionsPage } from './parseSubscriptionsPage.ts'

/** One authorized page, either a user-facing listing or a targeted lookup. */
export type SubscriptionPageRequest = {
  readonly activeChannelId: string
  readonly includeDescription: boolean
  readonly pageToken?: string
} & (
  | {
      readonly kind: 'list'
      readonly order: 'relevance' | 'alphabetical' | 'activity'
      readonly pageSize: number
    }
  | {
      readonly kind: 'check'
      readonly channelIds: readonly string[]
    }
)

/**
 * Selects the fields used for ownership checks, display and continuation.
 *
 * @param request - Active channel and either listing conditions or distinct target IDs.
 * @returns Parameters for one mine-only request. The check page size is independent of the ID count.
 * @throws RangeError if the targeted lookup lacks a nonempty set of distinct channel IDs.
 */
const createSubscriptionParams = (
  request: SubscriptionPageRequest,
): youtube_v3.Params$Resource$Subscriptions$List => {
  const description = request.includeDescription ? 'description,' : ''
  const params = {
    mine: true,
    part: ['id', 'snippet', 'contentDetails', 'subscriberSnippet'],
    fields:
      'items(id,' +
      `snippet(channelId,resourceId(kind,channelId),title,${description}publishedAt,thumbnails),` +
      'contentDetails(totalItemCount,newItemCount,activityType),' +
      `subscriberSnippet(channelId,title,${description}thumbnails)),` +
      'pageInfo(totalResults,resultsPerPage),nextPageToken',
    ...(request.pageToken === undefined ? {} : { pageToken: request.pageToken }),
  }
  if (request.kind === 'list') {
    return {
      ...params,
      order: request.order === 'activity' ? 'unread' : request.order,
      maxResults: request.pageSize,
    }
  }

  const { channelIds } = request
  if (
    channelIds.length === 0 ||
    new Set(channelIds).size !== channelIds.length ||
    channelIds.some((id) => !CHANNEL_ID_REGEX.test(id))
  ) {
    throw new RangeError('A subscription check requires distinct channel IDs.')
  }
  return { ...params, forChannelId: channelIds.join(','), maxResults: 50 }
}

/**
 * Sends one subscriptions.list request and verifies the returned subscriber IDs.
 *
 * @param request - Listing or lookup conditions, including the selected subscriber and any next token.
 * @param youtubeClient - OAuth client for the selected channel with read access.
 * @param signal - Cancels the request and response body read.
 * @returns A promise resolving to one page with identified row results, or a transport,
 * authorization, cursor or response failure without page data.
 * @throws RangeError for invalid lookup IDs or the caller's abort reason on cancellation.
 */
export const fetchSubscriptionsPage = async (
  request: SubscriptionPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<SubscriptionsPage>> => {
  signal.throwIfAborted()
  const params = createSubscriptionParams(request)
  const response = await requestYoutubeApi(
    (options) => youtubeClient.subscriptions.list(params, { ...options, redirect: 'error' }),
    signal,
    {
      method: 'subscriptions.list',
      authMethod: 'oauth',
      purpose: request.kind,
      hasPageToken: request.pageToken !== undefined,
    },
  )
  signal.throwIfAborted()
  return response.ok
    ? parseSubscriptionsPage(response.data, request.activeChannelId, request.includeDescription)
    : response
}
