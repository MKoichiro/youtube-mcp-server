import type { youtube_v3 } from '@googleapis/youtube'

import type { Result } from '#src/result/index'
import { success } from '#src/result/index'
import { normalizeVideoId } from '#src/videoId'
import { fetchVideos } from '#src/youtubeDataApi/videoInfo/fetchVideos'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'

import { buildVideoResultItems } from './buildVideoResultItems.ts'
import { createVideosRequest } from './createVideosRequest.ts'
import { type ResolvedVideoOptions, resolveVideoOptions } from './resolveVideoOptions.ts'
import type { GetVideoInfoInput } from './schema/inputSchema.ts'
import type { VideoResultItem } from './schema/structuredContentSchema.ts'

/**
 * Collects valid video IDs once each, in first-seen order.
 *
 * @param normalizedInputs - Inputs with their normalization results.
 * @returns The unique IDs whose normalization succeeded.
 */
const extractValidVideoIds = (
  normalizedInputs: {
    input: string
    normalizedIdResult: Result<string>
    options: ResolvedVideoOptions
  }[],
): string[] => [
  ...new Set(
    normalizedInputs.flatMap(({ normalizedIdResult }) =>
      normalizedIdResult.ok ? [normalizedIdResult.data] : [],
    ),
  ),
]

/**
 * Fetches metadata in one batch and projects it separately for every input, preserving order and
 * duplicates.
 *
 * @remarks
 * Invalid references and malformed video properties produce per-input errors. Missing videos have
 * both result and error set to null.
 * If every input is invalid, no API call is made. Transport failures, malformed envelopes, and
 * unexpected or duplicate IDs fail the entire request.
 * Successful results share the retrieval time recorded when the API call completes.
 *
 * @param input - Validated video references and optional per-video and global settings.
 * @param youtubeClient - Shared API-key client supplied by the server.
 * @param requestSignal - Optional cancellation signal checked during and after retrieval.
 * @returns A promise resolving to one result per input, or the failure returned by the batch fetch.
 * @throws Rejects with the abort reason on cancellation or with an unexpected exception from
 * retrieval.
 */
export const handleGetVideoInfo = async (
  { videos, globalOptions }: GetVideoInfoInput,
  youtubeClient: youtube_v3.Youtube,
  requestSignal?: AbortSignal,
): Promise<Result<VideoResultItem[]>> => {
  // Pair each original reference with its normalization result.
  const normalizedInputs = videos.map(({ video, localOptions }) => ({
    input: video,
    normalizedIdResult: normalizeVideoId(video),
    options: resolveVideoOptions(localOptions, globalOptions),
  }))

  // Fetch valid IDs once each in first-seen order.
  const validVideoIds = extractValidVideoIds(normalizedInputs)

  // Fetch and validate the API response.
  let retrievedAt = ''
  let videoResults: ReadonlyMap<string, Result<VideoMetadata>> = new Map()

  // Skip the API when every reference is invalid.
  if (validVideoIds.length > 0) {
    const fetchResult = await fetchVideos(
      createVideosRequest(
        validVideoIds,
        // Exclude invalid references when deciding which fields to request.
        normalizedInputs.flatMap(({ normalizedIdResult, options }) =>
          normalizedIdResult.ok ? [options] : [],
        ),
        globalOptions?.language,
      ),
      youtubeClient,
      requestSignal,
    )
    requestSignal?.throwIfAborted() // Discard the response if the request was cancelled.

    if (!fetchResult.ok) {
      return fetchResult
    }
    retrievedAt = new Date().toISOString()
    videoResults = fetchResult.data
  }

  // Project each result in input order, including duplicates.
  return success(buildVideoResultItems(normalizedInputs, videoResults, retrievedAt))
}
