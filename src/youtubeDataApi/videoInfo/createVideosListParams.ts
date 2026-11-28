import type { youtube_v3 } from '@googleapis/youtube'

import type { VideosRequest } from './types.ts'

/**
 * Builds videos.list parameters from normalized and deduplicated IDs. Copies the IDs without further
 * validation.
 *
 * @remarks
 * Always requests snippet, contentDetails, statistics, and liveStreamingDetails. The language
 * parameter is omitted when unspecified.
 *
 * @param videosRequest - IDs and optional preferred language for the batch.
 * @returns The SDK parameters including IDs, parts, and the preferred language when supplied.
 * @throws A RangeError if the ID array is empty.
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos/list}
 */
export const createVideosListParams = ({
  videoIds,
  language,
}: VideosRequest): youtube_v3.Params$Resource$Videos$List => {
  if (videoIds.length === 0) {
    throw new RangeError('At least one video ID is required')
  }

  return {
    id: [...videoIds],
    part: ['snippet', 'contentDetails', 'statistics', 'liveStreamingDetails'],
    ...(language === undefined ? {} : { hl: language }),
  }
}
