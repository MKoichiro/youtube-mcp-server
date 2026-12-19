import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import type { ChannelDetailFields, ChannelMetadata } from './channelDetailsSchema.ts'
import {
  type ChannelDetailsById,
  parseChannelDetails,
  parseChannelDetailsForHandle,
  parseMyChannelDetails,
} from './parseChannelDetails.ts'

/** Maximum number of distinct IDs in one channels.list request. */
const CHANNEL_DETAIL_BATCH_SIZE = 50

/**
 * Public channels selected by distinct IDs.
 *
 * @inline
 */
type IdRequest = ChannelDetailFields & {
  readonly kind: 'ids'
  readonly channelIds: readonly string[]
}

/**
 * Public details for a single normalized handle.
 *
 * @inline
 */
type HandleRequest = ChannelDetailFields & { readonly kind: 'handle'; readonly handle: string }

/**
 * The selected channel ID is checked locally against the authorized response.
 *
 * @inline
 */
type OwnerRequest = ChannelDetailFields & {
  readonly kind: 'mine'
  readonly expectedChannelId: string
}

type ChannelDetailsRequest = IdRequest | HandleRequest | OwnerRequest

/**
 * Chooses one filter and requests only the fields used for the selected view.
 *
 * @param request - Target and optional text fields for one request.
 * @returns Parameters with one filter, original text and any requested translations.
 * @throws RangeError if the supplied ID batch is empty, too large or contains duplicates.
 */
const createChannelDetailsParams = (
  request: ChannelDetailsRequest,
): youtube_v3.Params$Resource$Channels$List => {
  if (request.kind === 'ids') {
    const { channelIds } = request
    if (
      channelIds.length === 0 ||
      channelIds.length > CHANNEL_DETAIL_BATCH_SIZE ||
      new Set(channelIds).size !== channelIds.length
    ) {
      throw new RangeError(
        `A channel lookup requires 1 to ${CHANNEL_DETAIL_BATCH_SIZE} distinct IDs.`,
      )
    }
  }
  const owner = request.kind === 'mine'
  const part = [
    'id',
    'snippet',
    'brandingSettings',
    'contentDetails',
    'statistics',
    'status',
    'topicDetails',
  ]
  const fields = [
    'id',
    `snippet(title,${request.includeDescription ? 'description,' : ''}publishedAt,country,defaultLanguage,thumbnails)`,
    'brandingSettings(channel(keywords,unsubscribedTrailer),image/bannerExternalUrl)',
    owner
      ? 'contentDetails/relatedPlaylists(uploads,likes)'
      : 'contentDetails/relatedPlaylists/uploads',
    'statistics(subscriberCount,hiddenSubscriberCount,videoCount,viewCount)',
    owner
      ? 'status(privacyStatus,madeForKids,longUploadsStatus,selfDeclaredMadeForKids)'
      : 'status(privacyStatus,madeForKids)',
    'topicDetails/topicCategories',
  ]
  if (request.includeLocalizations) {
    // Language keys vary by channel. Request the map once and apply text limits locally.
    part.push('localizations')
    fields.push('localizations')
  }
  const filter =
    request.kind === 'ids'
      ? { id: [...request.channelIds] }
      : request.kind === 'handle'
        ? { forHandle: request.handle }
        : { mine: true }
  return {
    ...filter,
    part,
    fields: `items(${fields.join(',')}),pageInfo/totalResults,nextPageToken,prevPageToken`,
    maxResults: request.kind === 'ids' ? CHANNEL_DETAIL_BATCH_SIZE : 2,
  }
}

/**
 * Fetches one batch of public channels.
 *
 * @param request - Distinct channel IDs and requested text fields.
 * @param youtubeClient - Server API-key client.
 * @param signal - Cancels the request and body read.
 * @returns Verified rows by ID or a request or batch validation failure. Omitted IDs have no match.
 * @throws RangeError for an invalid batch or the signal's reason on cancellation.
 */
export function fetchChannelDetails(
  request: IdRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ChannelDetailsById>>
/**
 * Fetches a public channel directly by handle.
 *
 * @param request - Normalized handle and requested text fields.
 * @param youtubeClient - Server API-key client.
 * @param signal - Cancels the request and body read.
 * @returns The full row, null when unmatched, or a request or response failure.
 * @throws The signal's reason on cancellation.
 */
export function fetchChannelDetails(
  request: HandleRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ChannelMetadata | null>>
/**
 * Fetches public and private details together for the selected owner.
 *
 * @param request - Selected channel ID for verification and requested text fields.
 * @param youtubeClient - OAuth client authorized for the selected channel.
 * @param signal - Cancels the request and body read.
 * @returns The verified owner's details or a request, identity or validation failure.
 * @throws The signal's reason on cancellation.
 */
export function fetchChannelDetails(
  request: OwnerRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ChannelMetadata>>
/**
 * Sends one request and delegates identity and row validation according to its filter.
 *
 * @param request - One ID batch, one handle or the active owner and optional text fields.
 * @param youtubeClient - API-key client for public targets or OAuth client for the owner.
 * @param signal - Cancels transport and response processing.
 * @returns The batch map, a single row, null for an unmatched handle, or a classified failure.
 * @throws RangeError for an invalid batch or the signal's reason on cancellation.
 */
export async function fetchChannelDetails(
  request: ChannelDetailsRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<ChannelDetailsById | ChannelMetadata | null>> {
  signal.throwIfAborted()
  const params = createChannelDetailsParams(request)
  const response = await requestYoutubeApi(
    (options) => youtubeClient.channels.list(params, { ...options, redirect: 'error' }),
    signal,
    {
      method: 'channels.list',
      authMethod: request.kind === 'mine' ? 'oauth' : 'api-key',
      hasPageToken: false,
    },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  switch (request.kind) {
    case 'ids':
      return parseChannelDetails(response.data, request.channelIds, request)
    case 'handle':
      return parseChannelDetailsForHandle(response.data, request)
    case 'mine':
      return parseMyChannelDetails(response.data, request.expectedChannelId, request)
  }
}
