import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { fetchSubscriptionsPage } from '#src/youtubeDataApi/subscriptions/fetchSubscriptionsPage'
import type { SubscriptionMetadata } from '#src/youtubeDataApi/subscriptions/parseSubscriptionsPage'

/** Number of forChannelId targets verified against individual lookups, independent of page size. */
const SUBSCRIPTION_CHECK_BATCH_SIZE = 50

/**
 * Only the selected ID and its authorized client are needed while reading pages.
 * The handler checks the selection once before returning all results.
 *
 * @inline
 */
type SubscriberClient = Pick<ActiveChannelClient, 'channelId' | 'youtubeClient'>
type BatchRows = ReadonlyMap<string, Result<SubscriptionMetadata>>

/** Rows retain API order within each batch so the first available subscriber display is stable. */
export interface SubscriptionChecks {
  /** Null denotes no subscription in a complete batch. The channel may still need verification. */
  readonly byChannelId: ReadonlyMap<string, Result<SubscriptionMetadata | null>>
  /** First failed page, used when no input can carry the failure because all IDs matched. */
  readonly pageError: AppError | undefined
}

/**
 * Reads one group to completion and verifies that each row has a unique destination in the group.
 *
 * @param channelIds - Distinct destinations in this group.
 * @param active - Selected subscriber and authorized client.
 * @param includeDescription - Whether to request descriptions for both sides of the subscription.
 * @param signal - Cancels this page and prevents any subsequent page from starting.
 * @returns A promise resolving to identified rows on completion. An interrupted sequence retains
 * verified rows, but an ambiguous mapping or a subscriber mismatch discards the whole group.
 * @throws The caller's abort reason on cancellation.
 */
const lookupBatch = async (
  channelIds: readonly string[],
  active: SubscriberClient,
  includeDescription: boolean,
  signal: AbortSignal,
): Promise<Result<BatchRows, BatchRows>> => {
  const remaining = new Set(channelIds)
  const rows = new Map<string, Result<SubscriptionMetadata>>()
  const tokens = new Set<string>()
  let total: number | null = null
  let pageToken: string | null = null

  do {
    signal.throwIfAborted()
    const page = await fetchSubscriptionsPage(
      {
        kind: 'check',
        activeChannelId: active.channelId,
        channelIds,
        includeDescription,
        ...(pageToken === null ? {} : { pageToken }),
      },
      active.youtubeClient,
      signal,
    )
    signal.throwIfAborted()
    if (!page.ok) {
      // A page-level validation failure can hide a destination that cannot be attributed.
      if (
        page.error.name === EN.AUTH_CHANNEL_TOKEN_MISMATCH ||
        page.error.name === EN.YOUTUBE_RESPONSE_INVALID
      ) {
        return page
      }
      return failure(page.error, rows)
    }

    const { items, pageInfo, nextPageToken } = page.data
    for (const { channelId, subscription } of items) {
      if (!remaining.delete(channelId)) {
        return failure(EN.YOUTUBE_RESPONSE_INVALID)
      }
      rows.set(channelId, subscription)
    }

    // Keep the first reported total even when subsequent pages omit it. Identified row
    // errors still occupy one position in that total.
    total ??= pageInfo.totalResults
    const inconsistentTotal =
      total !== null &&
      (total > channelIds.length ||
        rows.size > total ||
        (pageInfo.totalResults !== null && pageInfo.totalResults !== total) ||
        (nextPageToken === null && rows.size !== total))
    const stalled =
      nextPageToken !== null &&
      (tokens.has(nextPageToken) || !items.some(({ subscription }) => subscription.ok))
    if (inconsistentTotal || stalled) {
      return failure(new AppError(EN.YOUTUBE_RESPONSE_INVALID), rows)
    }
    pageToken = nextPageToken
    if (pageToken !== null) {
      tokens.add(pageToken)
    }
  } while (pageToken !== null)

  return success(rows)
}

/**
 * Checks distinct destinations in first-seen order without retrying or falling back to a listing.
 *
 * @param channelIds - Distinct channel IDs after resolving aliases. An empty array needs no request.
 * @param active - The selected subscriber and its OAuth client.
 * @param includeDescription - Whether to request descriptions for each subscription.
 * @param signal - Cancels all remaining pages and groups.
 * @param batchSize - Maximum IDs per group. Defaults to the verified production size.
 * @returns A promise resolving to one outcome per ID, including any partial failures, or a
 * subscriber mismatch without data. A failed group does not invalidate other groups.
 * @throws RangeError for an invalid group size or duplicate targets, or the abort reason on cancellation.
 */
export const lookupSubscriptions = async (
  channelIds: readonly string[],
  active: SubscriberClient,
  includeDescription: boolean,
  signal: AbortSignal,
  batchSize = SUBSCRIPTION_CHECK_BATCH_SIZE,
): Promise<Result<SubscriptionChecks>> => {
  signal.throwIfAborted()
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > SUBSCRIPTION_CHECK_BATCH_SIZE) {
    throw new RangeError('Invalid subscription check batch size.')
  }
  if (new Set(channelIds).size !== channelIds.length) {
    throw new RangeError('Expected distinct subscription targets.')
  }
  const byChannelId = new Map<string, Result<SubscriptionMetadata | null>>()
  let pageError: AppError | undefined
  for (let start = 0; start < channelIds.length; start += batchSize) {
    const ids = channelIds.slice(start, start + batchSize)
    const batch = await lookupBatch(ids, active, includeDescription, signal)
    signal.throwIfAborted()
    if (!batch.ok) {
      if (batch.error.name === EN.AUTH_CHANNEL_TOKEN_MISMATCH) {
        return { ok: false, error: batch.error }
      }
      pageError ??= batch.error
    }
    for (const [id, row] of batch.data ?? []) {
      byChannelId.set(id, row)
    }
    for (const id of ids) {
      if (!byChannelId.has(id)) {
        byChannelId.set(id, batch.ok ? success(null) : { ok: false, error: batch.error })
      }
    }
  }
  return success({ byChannelId, pageError })
}
