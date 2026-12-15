import type { youtube_v3 } from '@googleapis/youtube'

import type { ReadConnectedChannels } from '#src/auth/channelAccess/readConnectedChannels'
import { type AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'
import {
  CHANNEL_TITLE_BATCH_SIZE,
  fetchChannelTitles,
} from '#src/youtubeDataApi/channels/fetchChannelTitles'

import type { ListConnectedChannelsResult } from './schema/structuredContentSchema.ts'

/**
 * Lists the registered channels and the current selection using public titles from YouTube.
 *
 * @param apiKeyClient - Shared API-key client for public title lookups.
 * @param readConnectedChannels - Reads the registered IDs and selection from the store on each call.
 * @param signal - Cancels lookups and prevents further processing after a store read.
 * @returns A promise resolving to the final list, including an empty list when disconnected.
 * A title lookup failure carries the list with available titles. Store failures and newly
 * registered IDs return an error without a list.
 * @throws Rejects with the abort reason on cancellation.
 */
export const handleListConnectedChannels = async (
  apiKeyClient: youtube_v3.Youtube,
  readConnectedChannels: ReadConnectedChannels,
  signal: AbortSignal,
): Promise<Result<ListConnectedChannelsResult, ListConnectedChannelsResult>> => {
  signal.throwIfAborted()
  const initial = await readConnectedChannels()
  signal.throwIfAborted()
  if (!initial.ok) {
    return initial
  }
  const { channelIds } = initial.data
  if (channelIds.length === 0) {
    return success({ activeChannelId: null, channels: [] })
  }

  // Keep all initial IDs so a failed lookup cannot make an existing registration look new.
  const titles = new Map<string, string | null>(channelIds.map((id) => [id, null]))
  let lookupError: AppError | undefined
  for (let start = 0; start < channelIds.length; start += CHANNEL_TITLE_BATCH_SIZE) {
    const batch = channelIds.slice(start, start + CHANNEL_TITLE_BATCH_SIZE)
    const result = await fetchChannelTitles(batch, apiKeyClient, signal)
    signal.throwIfAborted()
    if (!result.ok) {
      lookupError = result.error
      break
    }
    for (const [id, title] of result.data) {
      titles.set(id, title)
    }
  }

  // Recheck even after a failed lookup. A store change can invalidate the entire result.
  const latest = await readConnectedChannels()
  signal.throwIfAborted()
  if (!latest.ok) {
    return latest
  }
  const { activeChannelId, channelIds: finalIds } = latest.data
  if (finalIds.length === 0) {
    return success({ activeChannelId: null, channels: [] })
  }
  if (finalIds.some((id) => !titles.has(id))) {
    return failure(EN.AUTH_REGISTRATION_CHANGED)
  }

  const channels = finalIds.map((channelId) => ({
    channelId,
    channelTitle: titles.get(channelId) ?? null,
  }))
  if (lookupError !== undefined) {
    const { code, message } = lookupError
    return failure(lookupError, { activeChannelId, channels, error: { code, message } })
  }
  return success({ activeChannelId, channels })
}
