import type { youtube_v3 } from '@googleapis/youtube'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import { lookupChannelHandles } from '#src/tools/channelBatch/lookupChannelHandles'
import {
  prepareChannelInputs,
  type PreparedChannelInputs,
} from '#src/tools/channelBatch/prepareChannelInputs'
import { resolveChannelInfoOptions } from '#src/tools/channelInfo/inputFields'
import { projectChannelInfo } from '#src/tools/channelInfo/projectChannelInfo'
import type {
  ChannelDetailFields,
  ChannelMetadata,
} from '#src/youtubeDataApi/channels/channelDetailsSchema'
import { fetchChannelDetails } from '#src/youtubeDataApi/channels/fetchChannelDetails'

import type { GetChannelInfoInput } from './schema/inputSchema.ts'
import type { GetChannelInfoResult } from './schema/structuredContentSchema.ts'

/** Null is a normal no-match outcome. An HTTP rejection remains a failure even with the same code. */
type ChannelLookup = Result<ChannelMetadata | null>

/**
 * Fetches details by handle first, then batches only the IDs whose data is still missing.
 *
 * @param targets - Normalized references and distinct lookup targets.
 * @param fields - Optional fields shared by all requests.
 * @param youtubeClient - API-key client for public data.
 * @param signal - Cancels current requests and prevents subsequent requests.
 * @returns The outcome for each distinct public ID or handle, including individual failures.
 * @throws The abort reason on cancellation.
 */
const lookupDetails = async (
  targets: PreparedChannelInputs,
  fields: ChannelDetailFields,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<ReadonlyMap<string, ChannelLookup>> => {
  const handles = await lookupChannelHandles(
    targets.handles,
    (handle, requestSignal) =>
      fetchChannelDetails({ ...fields, kind: 'handle', handle }, youtubeClient, requestSignal),
    signal,
  )
  signal.throwIfAborted()

  // IDs start with UC and handles with @. A shared map keeps aliases on the first successful row.
  const details = new Map<string, ChannelLookup>()
  for (const [handle, outcome] of handles) {
    if (outcome.ok && outcome.data !== null) {
      const id = outcome.data.id
      const first = details.get(id) ?? outcome
      details.set(id, first)
      details.set(handle, first)
    } else {
      details.set(handle, outcome)
    }
  }

  const channelIds = targets.channelIds.filter((id) => !details.has(id))
  if (channelIds.length > 0) {
    const batch = await fetchChannelDetails(
      { ...fields, kind: 'ids', channelIds },
      youtubeClient,
      signal,
    )
    signal.throwIfAborted()
    for (const id of channelIds) {
      details.set(id, batch.ok ? (batch.data.get(id) ?? success(null)) : batch)
    }
  }
  return details
}

/**
 * Retrieves public channel details using only the server API key.
 *
 * @param input - Validated references and request-wide display settings.
 * @param youtubeClient - Shared public YouTube client.
 * @param signal - Cancels lookups and prevents returning stale results.
 * @returns Results in input order, including duplicates and per-input errors. Execution failures
 * carry the full results array. Too many distinct handles fail before any request without a body.
 * @throws The abort reason if the call is cancelled.
 */
export const handleGetChannelInfo = async (
  input: GetChannelInfoInput,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<GetChannelInfoResult, GetChannelInfoResult>> => {
  signal.throwIfAborted()
  const prepared = prepareChannelInputs(input.channels)
  if (!prepared.ok) {
    return prepared
  }
  const options = resolveChannelInfoOptions(input)
  const { includeDescription, includeLocalizations } = options
  const details = await lookupDetails(
    prepared.data,
    { includeDescription, includeLocalizations },
    youtubeClient,
    signal,
  )
  signal.throwIfAborted()

  let firstFailure: AppError | undefined
  const results: GetChannelInfoResult['results'] = []
  for (const { input: original, reference } of prepared.data.entries) {
    if (!reference.ok) {
      const { code, message } = reference.error
      results.push({ input: original, result: null, error: { code, message } })
      continue
    }
    const target = reference.data
    const key = target.kind === 'id' ? target.channelId : target.handle
    const outcome = details.get(key)
    if (!outcome) {
      throw new Error('Missing lookup outcome for a normalized channel reference.')
    }
    if (outcome.ok && outcome.data !== null) {
      results.push({
        input: original,
        result: projectChannelInfo(outcome.data, options),
        error: null,
      })
      continue
    }

    const error = outcome.ok
      ? new AppError(EN.PUBLIC_CHANNEL_UNAVAILABLE, {
          params: { reason: 'Channel not found. Check the channel ID, handle, or URL' },
        })
      : outcome.error
    if (!outcome.ok) {
      firstFailure ??= error
    }
    results.push({
      input: original,
      result: null,
      error: { code: error.code, message: error.message },
    })
  }
  return firstFailure ? failure(firstFailure, { results }) : success({ results })
}
