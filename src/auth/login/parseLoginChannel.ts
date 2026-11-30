import { z } from 'zod'

import { type Result, success } from '#src/result/index'
import { parseSingleChannel } from '#src/youtubeDataApi/channels/parseSingleChannel'

/**
 * Reads a usable channel title from the snippet. An unavailable title yields `null`.
 *
 * @example
 * ```json
 * { "title": "Example channel" }
 * ```
 */
const channelSnippetSchema = z
  .object({ title: z.string().refine((title) => title.trim().length > 0) })
  .nullable()
  .catch(null)

/** YouTube channel uniquely identified by this authorization. */
export interface LoginChannel {
  readonly channelId: string
  /** Channel title, or `null` if unavailable. */
  readonly displayName: string | null
}

/**
 * Identify exactly one authorized channel from the first `channels.list` response.
 *
 * @param value - Response for `mine: true` without a page token. Partial responses must include IDs and pagination fields.
 * @returns The channel ID and display name, or a failure for a malformed page or an ambiguous channel.
 */
export const parseLoginChannel = (value: unknown): Result<LoginChannel> => {
  const channel = parseSingleChannel(value)
  if (!channel.ok) {
    return channel
  }

  const snippet = channelSnippetSchema.parse(channel.data.snippet)
  return success({ channelId: channel.data.id, displayName: snippet?.title ?? null })
}
