import type { youtube_v3 } from '@googleapis/youtube'
import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { failure, type Result, success } from '#src/result/index'
import type { PlaylistItemsAuthMethod } from '#src/youtubeDataApi/mapYoutubeApiError'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

/** Search one playlist for a normalized video ID, starting at the supplied YouTube page token. */
export interface PlaylistItemCandidatesPageRequest {
  readonly playlistId: string
  readonly videoId: string
  readonly pageToken?: string
}

/** One occurrence of the requested video, with its position counted from one in the full playlist. */
export interface PlaylistItemCandidate {
  readonly playlistItemId: string
  readonly playlistPosition: number
  readonly videoId: string
  readonly title: string | null
}

/** Matching occurrences in response order and the YouTube token for the next page, if any. */
export interface PlaylistItemCandidatesPage {
  readonly items: readonly PlaylistItemCandidate[]
  readonly nextPageToken: string | null
}

/**
 * Validates the fields needed to identify a matching occurrence and convert its position.
 *
 * @example
 * ```ts
 * candidatePageSchema.parse({
 *   items: [{
 *     id: 'item-A',
 *     snippet: {
 *       playlistId: 'PLstudy', position: 0,
 *       resourceId: { kind: 'youtube#video', videoId: '01234567890' },
 *     },
 *   }],
 * })
 * ```
 */
const candidatePageSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      snippet: z.object({
        playlistId: z.string(),
        position: z
          .int()
          .nonnegative()
          .max(Number.MAX_SAFE_INTEGER - 1),
        title: z.string().nullish(),
        resourceId: z.object({ kind: z.literal('youtube#video'), videoId: z.string() }),
      }),
    }),
  ),
  nextPageToken: z.string().min(1).nullish(),
})

/**
 * Reads one page of occurrences for one playlist and video using the supplied client.
 *
 * @param request - Normalized playlist and video IDs. Omit pageToken for the first page.
 * @param youtubeClient - YouTube client selected for this search.
 * @param authMethod - Authentication method used by youtubeClient.
 * @param signal - Cancels the request and response-body read.
 * @returns A promise resolving to the verified rows and next token (null on the last page),
 * or a failure. A malformed page, a mismatched row, or a rejected upstream token yields error 3006.
 * @throws Rejects with the signal's reason on cancellation.
 */
export const fetchPlaylistItemCandidatesPage = async (
  request: PlaylistItemCandidatesPageRequest,
  youtubeClient: youtube_v3.Youtube,
  authMethod: PlaylistItemsAuthMethod,
  signal: AbortSignal,
): Promise<Result<PlaylistItemCandidatesPage>> => {
  signal.throwIfAborted()
  const { playlistId, videoId, pageToken } = request
  const response = await requestYoutubeApi(
    (options) =>
      youtubeClient.playlistItems.list(
        {
          playlistId,
          videoId,
          part: ['snippet'],
          maxResults: 50,
          fields:
            'nextPageToken,items(id,snippet(playlistId,position,title,resourceId(kind,videoId)))',
          ...(pageToken === undefined ? {} : { pageToken }),
        },
        { ...options, redirect: 'error' },
      ),
    signal,
    { method: 'playlistItems.list', authMethod, hasPageToken: pageToken !== undefined },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    if (response.error.name === EN.INPUT_INVALID_PLAYLIST_CURSOR) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID, { cause: response.error })
    }
    return response
  }

  const parsed = candidatePageSchema.safeParse(response.data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }

  const items: PlaylistItemCandidate[] = []
  for (const { id, snippet } of parsed.data.items) {
    if (snippet.playlistId !== playlistId || snippet.resourceId.videoId !== videoId) {
      return failure(EN.YOUTUBE_RESPONSE_INVALID)
    }
    items.push({
      playlistItemId: id,
      playlistPosition: snippet.position + 1,
      videoId,
      title: snippet.title ?? null,
    })
  }
  return success({ items, nextPageToken: parsed.data.nextPageToken ?? null })
}
