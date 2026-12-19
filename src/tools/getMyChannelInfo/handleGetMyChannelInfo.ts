import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { type Result, success } from '#src/result/index'
import { resolveChannelInfoOptions } from '#src/tools/channelInfo/inputFields'
import { projectMyChannelInfo } from '#src/tools/channelInfo/projectChannelInfo'
import { fetchChannelDetails } from '#src/youtubeDataApi/channels/fetchChannelDetails'

import type { GetMyChannelInfoInput } from './schema/inputSchema.ts'
import type { GetMyChannelInfoResult } from './schema/structuredContentSchema.ts'

/**
 * Reads one authorized channel and rechecks the active selection before releasing owner data.
 *
 * @param input - Validated text settings for the selected channel.
 * @param getActiveChannelClient - Provides the selected ID, read client and final selection check.
 * @param signal - Cancels authorization, retrieval and the final check.
 * @returns The verified owner's channel details or a failure without any channel data.
 * @throws The abort reason if the call is cancelled.
 */
export const handleGetMyChannelInfo = async (
  input: GetMyChannelInfoInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<GetMyChannelInfoResult>> => {
  signal.throwIfAborted()
  const active = await getActiveChannelClient('read', signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId, youtubeClient, confirmStillActive } = active.data
  const options = resolveChannelInfoOptions(input)
  const channel = await fetchChannelDetails(
    {
      kind: 'mine',
      expectedChannelId: channelId,
      includeDescription: options.includeDescription,
      includeLocalizations: options.includeLocalizations,
    },
    youtubeClient,
    signal,
  )
  signal.throwIfAborted()
  if (!channel.ok) {
    return channel
  }

  const result = projectMyChannelInfo(channel.data, options)
  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  return confirmed.ok ? success(result) : confirmed
}
