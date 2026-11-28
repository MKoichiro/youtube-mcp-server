import type { youtube_v3 } from '@googleapis/youtube'

import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import { createVideosListParams } from './createVideosListParams.ts'
import { parseVideosResponse } from './parseVideosResponse.ts'
import type { VideoMetadata, VideosRequest } from './types.ts'

/**
 * Fetches a batch with one videos.list call and validates results by video ID.
 *
 * @remarks
 * Retrieval and envelope failures fail the whole request. Invalid fields on a single video produce a
 * failure for that ID and a warning with the validation details.
 *
 * @param videosRequest - Retrieval settings with at least one normalized, deduplicated video ID.
 * @param youtubeClient - Shared API-key client.
 * @param requestSignal - Optional cancellation signal. Without it only the request timeout applies.
 * @returns A promise resolving to results by ID or a request-wide failure.
 * @throws Rejects with a RangeError for an empty ID list, with the request's reason on cancellation,
 * or with an unexpected parsing exception.
 */
export const fetchVideos = async (
  videosRequest: VideosRequest,
  youtubeClient: youtube_v3.Youtube,
  requestSignal?: AbortSignal,
): Promise<Result<ReadonlyMap<string, Result<VideoMetadata>>>> => {
  // Build parameters first so an invalid request is distinguished from a transport failure.
  const params = createVideosListParams(videosRequest)

  const fetchResult = await requestYoutubeApi(
    (options) => youtubeClient.videos.list(params, options),
    requestSignal,
  )
  requestSignal?.throwIfAborted() // Skip validation after cancellation.

  if (!fetchResult.ok) {
    return fetchResult
  }

  const parseResult = parseVideosResponse(fetchResult.data, videosRequest)
  if (parseResult.ok) {
    // Record validation details here because the public item only carries the public error.
    for (const result of parseResult.data.values()) {
      if (!result.ok) {
        logger.warn('youtube.response.item_invalid', { error: result.error })
      }
    }
  }

  return parseResult
}
