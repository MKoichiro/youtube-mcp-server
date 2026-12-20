import type { youtube_v3 } from '@googleapis/youtube'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { lookupChannelHandles } from '#src/tools/channelBatch/lookupChannelHandles'
import {
  prepareChannelInputs,
  type PreparedChannelInputs,
} from '#src/tools/channelBatch/prepareChannelInputs'
import { DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS } from '#src/tools/channelDescription/descriptionMaxChars'
import { projectSubscriber } from '#src/tools/subscriptions/projectSubscriber'
import { projectSubscription } from '#src/tools/subscriptions/projectSubscription'
import type { Subscription } from '#src/tools/subscriptions/subscriptionSchema'
import { fetchExistingChannelIds } from '#src/youtubeDataApi/channels/fetchExistingChannelIds'
import { lookupChannelIdForHandle } from '#src/youtubeDataApi/channels/lookupChannelIdForHandle'

import { lookupSubscriptions, type SubscriptionChecks } from './lookupSubscriptions.ts'
import type { CheckMySubscriptionsInput } from './schema/inputSchema.ts'
import type { CheckMySubscriptionsResult } from './schema/structuredContentSchema.ts'

/** Missing channels and invalid references carry individual errors with executionFailed set to false. */
type CheckProblem = { error: AppError; executionFailed: boolean }

type Target =
  { input: string; channelId: string } | ({ input: string; channelId: null } & CheckProblem)
type Destination = { channelId: string } & ({ subscription: Subscription | null } | CheckProblem)

/**
 * Describes a complete lookup without a matching public channel.
 *
 * @returns An individual error that does not mark the tool execution as failed.
 */
const channelNotFound = (): AppError =>
  new AppError(EN.PUBLIC_CHANNEL_UNAVAILABLE, {
    params: { reason: 'Channel not found. Check the channel ID, handle, or URL' },
  })

/**
 * Resolves handles once and deduplicates IDs in original input order, including mixed aliases.
 *
 * @param prepared - Normalized references, including individual input errors.
 * @param youtubeClient - API-key client for public channel lookups.
 * @param signal - Cancels handle resolution and queued requests.
 * @returns A promise resolving to the input positions, distinct IDs and IDs verified by a handle.
 * @throws The abort reason on cancellation or an error if a handle outcome is missing.
 */
const resolveTargets = async (
  prepared: PreparedChannelInputs,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
) => {
  const handles = await lookupChannelHandles(
    prepared.handles,
    (handle, requestSignal) =>
      lookupChannelIdForHandle(handle, youtubeClient, 'api-key', requestSignal),
    signal,
  )
  signal.throwIfAborted()
  const ids = new Set<string>()
  const verified = new Set<string>()
  const targets: Target[] = []
  for (const { input, reference } of prepared.entries) {
    if (!reference.ok) {
      targets.push({ input, channelId: null, error: reference.error, executionFailed: false })
      continue
    }
    const ref = reference.data
    if (ref.kind === 'id') {
      ids.add(ref.channelId)
      targets.push({ input, channelId: ref.channelId })
      continue
    }
    const found = handles.get(ref.handle)
    if (!found) {
      throw new Error('Missing channel handle lookup result.')
    }
    if (!found.ok || found.data === null) {
      targets.push({
        input,
        channelId: null,
        error: found.ok ? channelNotFound() : found.error,
        executionFailed: !found.ok,
      })
      continue
    }
    ids.add(found.data)
    verified.add(found.data)
    targets.push({ input, channelId: found.data })
  }
  return { targets, channelIds: [...ids], verified }
}

/**
 * Projects each verified subscription once in API order and checks only unresolved candidates.
 *
 * @param checks - Subscription outcomes for all distinct destination IDs.
 * @param verified - IDs whose existence was confirmed by a successful handle lookup.
 * @param descriptionMaxChars - Shared limit for subscriber and destination descriptions.
 * @param youtubeClient - API-key client for checking public IDs.
 * @param signal - Cancels the optional public lookup.
 * @returns A promise resolving to subscriber details and a subscription, verified absence,
 * normal channel miss or execution failure for each ID.
 * @throws The abort reason on cancellation.
 */
const checkDestinations = async (
  checks: SubscriptionChecks,
  verified: ReadonlySet<string>,
  descriptionMaxChars: number,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
) => {
  const destinations = new Map<string, Destination>()
  let subscriber: CheckMySubscriptionsResult['subscriber'] = null
  const pending: string[] = []
  for (const [id, row] of checks.byChannelId) {
    if (!row.ok) {
      destinations.set(id, { channelId: id, error: row.error, executionFailed: true })
    } else if (row.data !== null) {
      subscriber ??= projectSubscriber(row.data.subscriberSnippet, descriptionMaxChars)
      destinations.set(id, {
        channelId: id,
        subscription: projectSubscription(row.data, descriptionMaxChars),
      })
    } else if (verified.has(id)) {
      destinations.set(id, { channelId: id, subscription: null })
    } else {
      pending.push(id)
    }
  }
  if (pending.length > 0) {
    const existing = await fetchExistingChannelIds(pending, youtubeClient, signal)
    signal.throwIfAborted()
    for (const id of pending) {
      if (existing.ok && existing.data.has(id)) {
        destinations.set(id, { channelId: id, subscription: null })
      } else {
        destinations.set(id, {
          channelId: id,
          error: existing.ok ? channelNotFound() : existing.error,
          executionFailed: !existing.ok,
        })
      }
    }
  }
  return { subscriber, destinations }
}

/**
 * Checks the selected channel's subscriptions without consulting the listing or its cursor.
 *
 * @param input - Validated channel references and optional description limit.
 * @param youtubeClient - API-key client for public handle and existence checks.
 * @param getActiveChannelClient - Supplies the selected subscriber's OAuth client and final check.
 * @param signal - Cancels authorization, lookups and the final selection check.
 * @returns A promise resolving to input-ordered results. Execution failures carry partial results.
 * Handle limits, authorization and identity failures return no subscription data.
 * @throws The abort reason on cancellation or an error if an expected lookup result is missing.
 */
export const handleCheckMySubscriptions = async (
  input: CheckMySubscriptionsInput,
  youtubeClient: youtube_v3.Youtube,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<CheckMySubscriptionsResult, CheckMySubscriptionsResult>> => {
  signal.throwIfAborted()
  const prepared = prepareChannelInputs(input.channels)
  if (!prepared.ok) {
    return prepared
  }
  const active = await getActiveChannelClient('read', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }
  const { targets, channelIds, verified } = await resolveTargets(
    prepared.data,
    youtubeClient,
    signal,
  )
  const limit = input.descriptionMaxChars ?? DEFAULT_CHANNEL_DESCRIPTION_MAX_CHARS
  const checks = await lookupSubscriptions(channelIds, active.data, limit !== 0, signal)
  signal.throwIfAborted()
  if (!checks.ok) {
    return checks
  }
  const { subscriber, destinations } = await checkDestinations(
    checks.data,
    verified,
    limit,
    youtubeClient,
    signal,
  )
  signal.throwIfAborted()

  const results: CheckMySubscriptionsResult['results'] = []
  let firstFailure: AppError | undefined
  for (const target of targets) {
    const original = target.input
    const check = target.channelId === null ? target : destinations.get(target.channelId)
    if (!check) {
      throw new Error('Missing subscription check for a resolved channel.')
    }
    if ('error' in check) {
      if (check.executionFailed) {
        firstFailure ??= check.error
      }
      const { code, message } = check.error
      results.push({
        input: original,
        channelId: check.channelId,
        status: 'unknown',
        subscription: null,
        error: { code, message },
      })
      continue
    }
    const { channelId, subscription } = check
    results.push(
      subscription === null
        ? { input: original, channelId, status: 'notSubscribed', subscription: null, error: null }
        : { input: original, channelId, status: 'subscribed', subscription, error: null },
    )
  }

  const body = { activeChannelId: active.data.channelId, subscriber, results }
  const confirmed = await active.data.confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }
  firstFailure ??= checks.data.pageError
  return firstFailure ? failure(firstFailure, body) : success(body)
}
