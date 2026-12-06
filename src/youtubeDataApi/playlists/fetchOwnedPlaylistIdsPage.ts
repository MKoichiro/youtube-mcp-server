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
 * Reads playlist IDs and the item counts used to check move destinations.
 *
 * @example
 * ```json
 * { "items": [{ "id": "PL123", "contentDetails": { "itemCount": 0 } }] }
 * ```
 */
const ownedPlaylistCountsPageSchema = ownedPlaylistIdsPageSchema.extend({
  items: z.array(
    z.object({
      id: z.string().regex(PLAYLIST_ID_REGEX),
      contentDetails: z.object({ itemCount: z.int().nonnegative() }),
    }),
  ),
})

type OwnedPlaylistIdsPage = z.output<typeof ownedPlaylistIdsPageSchema>
type OwnedPlaylistCountsPage = z.output<typeof ownedPlaylistCountsPageSchema>

/**
 * Reads one page of owned playlists with the number of items in each playlist.
 *
 * @param pageToken - Token from the preceding page, or undefined for the first page.
 * @param youtubeClient - OAuth client for the selected channel.
 * @param signal - Cancels the request and the response-body read.
 * @param detail - Requests the item count needed to check a move destination.
 * @returns A promise resolving to IDs with validated counts, or a retrieval or validation failure.
 * @throws Rejects with the signal's reason on cancellation.
 */
export function fetchOwnedPlaylistIdsPage(
  pageToken: string | undefined,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
  detail: 'itemCount',
): Promise<Result<OwnedPlaylistCountsPage>>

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
export function fetchOwnedPlaylistIdsPage(
  pageToken: string | undefined,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
): Promise<Result<OwnedPlaylistIdsPage>>

/**
 * Selects the YouTube fields and response schema for one page of the ownership search.
 *
 * @param pageToken - Token from the preceding page, or undefined for the first page.
 * @param youtubeClient - OAuth client for the selected channel.
 * @param signal - Cancels the request and the response-body read.
 * @param detail - Requests item counts when supplied. Omit to read only playlist IDs.
 * @returns A promise resolving to the requested page, or a retrieval or validation failure.
 * @throws Rejects with the signal's reason on cancellation.
 */
export async function fetchOwnedPlaylistIdsPage(
  pageToken: string | undefined,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
  detail?: 'itemCount',
): Promise<Result<OwnedPlaylistIdsPage | OwnedPlaylistCountsPage>> {
  const projection =
    detail === 'itemCount'
      ? {
          part: ['id', 'contentDetails'],
          fields: 'nextPageToken,items(id,contentDetails/itemCount)',
          schema: ownedPlaylistCountsPageSchema,
        }
      : { part: ['id'], fields: 'nextPageToken,items(id)', schema: ownedPlaylistIdsPageSchema }
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.playlists.list(
        {
          mine: true,
          part: projection.part,
          fields: projection.fields,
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

  const parsed = projection.schema.safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }
  return success(parsed.data)
}
