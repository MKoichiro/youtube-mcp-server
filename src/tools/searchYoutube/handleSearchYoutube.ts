import type { youtube_v3 } from '@googleapis/youtube'

import { normalizeChannelReference } from '#src/channelReference'
import { type Result, success } from '#src/result/index'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import { fetchSearchPage } from '#src/youtubeDataApi/search/fetchSearchPage'

import { resolveSearchPageRequest } from './resolveSearchPageRequest.ts'
import type { SearchYoutubeInput } from './schema/inputSchema.ts'
import type { SearchYoutubePage } from './schema/structuredContentSchema.ts'
import { encodeSearchCursor } from './searchCursorCodec.ts'

/**
 * Resolves a first-page channel reference locally when possible.
 *
 * @param channel - A channel ID, handle or supported channel URL from the first page.
 * @param apiKeyClient - Server API-key client for handle lookups.
 * @param signal - Cancels the handle lookup.
 * @returns A promise resolving to the channel ID, or an input or lookup failure.
 * @throws Rejects with the abort reason if the lookup is cancelled.
 */
const resolveChannelId = async (
  channel: string,
  apiKeyClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<string>> => {
  const reference = normalizeChannelReference(channel)
  if (!reference.ok) {
    return reference
  }
  return reference.data.kind === 'id'
    ? success(reference.data.channelId)
    : fetchChannelIdForHandle(reference.data.handle, apiKeyClient, 'api-key', signal)
}

/**
 * Retrieves one public search page and carries the resolved conditions into the next cursor.
 *
 * @param input - Validated first-page arguments or the previous page's cursor alone.
 * @param apiKeyClient - Server API-key client for both channel lookup and search.
 * @param signal - Cancels the lookup and the search, including the response body read.
 * @returns A promise resolving to the ordered search page, or an input, lookup or search failure.
 * The next cursor is null only when YouTube supplies no next page token.
 * @throws Rejects with the abort reason on cancellation.
 */
export const handleSearchYoutube = async (
  input: SearchYoutubeInput,
  apiKeyClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<SearchYoutubePage>> => {
  signal.throwIfAborted()
  const resolved = resolveSearchPageRequest(input)
  if (!resolved.ok) {
    return resolved
  }

  const { request, channel } = resolved.data
  let { conditions } = request
  // Continuations already carry the channel ID, even if the first page used a handle.
  if (channel !== undefined) {
    const channelId = await resolveChannelId(channel, apiKeyClient, signal)
    signal.throwIfAborted()
    if (!channelId.ok) {
      return channelId
    }
    conditions = { ...conditions, channelId: channelId.data }
  }

  const page = await fetchSearchPage({ ...request, conditions }, apiKeyClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const { nextPageToken, ...content } = page.data
  return success({
    ...content,
    nextCursor:
      nextPageToken === null
        ? null
        : encodeSearchCursor({
            version: 1,
            tool: 'search-youtube',
            conditions,
            pageSize: request.pageSize,
            pageToken: nextPageToken,
          }),
  })
}
