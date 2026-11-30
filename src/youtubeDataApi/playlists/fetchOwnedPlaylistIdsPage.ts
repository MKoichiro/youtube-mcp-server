import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

/**
 * Reads the IDs and continuation token used to check playlist ownership.
 *
 * @example
 * ```json
 * { "items": [{ "id": "PL123" }], "nextPageToken": "page-2" }
 * ```
 */
const ownedPlaylistIdsPageSchema = z.object({
  items: z.array(z.object({ id: z.string().regex(PLAYLIST_ID_REGEX) })),
  nextPageToken: z.string().min(1).nullish(),
})

/**
 * Reads one page of user-created playlist IDs using the selected channel's authorization.
 *
 * @param pageToken - Token from the preceding page, or undefined to read the first page.
 * @param youtubeClient - OAuth client obtained for the channel at the start of the write.
 * @param signal - Cancels the request and the response-body read.
 * @returns A promise resolving to one page of IDs, or a retrieval or validation failure.
 * An absent or null nextPageToken marks the last page.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchOwnedPlaylistIdsPage = async (
  pageToken: string | undefined,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<z.output<typeof ownedPlaylistIdsPageSchema>>> => {
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.playlists.list(
        {
          mine: true,
          part: ['id'],
          fields: 'nextPageToken,items(id)',
          maxResults: 50,
          ...(pageToken === undefined ? {} : { pageToken }),
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'playlists.list', authMethod: 'oauth', hasPageToken: pageToken !== undefined },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    // YouTube supplied this token during the ownership check.
    if (response.error.name === EN.INPUT_INVALID_PLAYLIST_CURSOR) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID, { cause: response.error })
    }
    return response
  }

  const parsed = ownedPlaylistIdsPageSchema.safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }
  return success(parsed.data)
}
