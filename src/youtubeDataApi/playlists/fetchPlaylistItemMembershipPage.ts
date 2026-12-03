import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

/**
 * Reads the item ID, its containing playlist ID, and the continuation token.
 *
 * @example
 * ```ts
 * membershipPageSchema.parse({
 *   items: [{ id: 'item.C_12-xy', snippet: { playlistId: 'PLstudy' } }],
 *   nextPageToken: 'page-2',
 * })
 * ```
 */
const membershipPageSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      snippet: z.object({ playlistId: z.string().regex(PLAYLIST_ID_REGEX) }),
    }),
  ),
  nextPageToken: z.string().min(1).nullish(),
})

/**
 * Reads one page of playlist memberships for a batch of requested item IDs.
 *
 * @param playlistItemIds - One to 50 distinct item IDs validated by the removal tool.
 * @param pageToken - Token from the preceding page of this batch, or undefined for the first page.
 * @param youtubeClient - OAuth client obtained for the selected channel at the start of the write.
 * @param signal - Cancels the request and the response-body read.
 * @returns A promise resolving to the returned IDs and their containing playlists.
 * An absent or null nextPageToken marks the last page. A malformed response, an unexpected or
 * repeated item ID on this page, or a rejected upstream page token yields error 3006.
 * @throws Rejects with the signal's reason on cancellation or a RangeError for an invalid batch size.
 */
export const fetchPlaylistItemMembershipPage = async (
  playlistItemIds: readonly string[],
  pageToken: string | undefined,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<z.output<typeof membershipPageSchema>>> => {
  signal.throwIfAborted()
  if (playlistItemIds.length === 0 || playlistItemIds.length > 50) {
    throw new RangeError('A membership request requires between 1 and 50 playlist item IDs.')
  }

  const remainingIds = new Set(playlistItemIds)
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.playlistItems.list(
        {
          id: [...playlistItemIds],
          part: ['snippet'],
          maxResults: 50,
          fields: 'nextPageToken,items(id,snippet/playlistId)',
          ...(pageToken === undefined ? {} : { pageToken }),
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'playlistItems.list', authMethod: 'oauth', hasPageToken: pageToken !== undefined },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    if (response.error.name === EN.INPUT_INVALID_PLAYLIST_CURSOR) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID, { cause: response.error })
    }
    return response
  }

  const parsed = membershipPageSchema.safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }
  for (const { id } of parsed.data.items) {
    if (!remainingIds.delete(id)) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
  }
  return success(parsed.data)
}
