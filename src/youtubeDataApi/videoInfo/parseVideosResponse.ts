import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatIssuePath, formatValidationIssues } from '#src/formatValidationIssues'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import type { VideoMetadata, VideosRequest } from './types.ts'
import { videoDetailsSchema, videosResponseSchema } from './videosResponseSchema.ts'

/**
 * Validates and transforms the remaining fields of an API item whose ID was already verified.
 *
 * @param item - Video item with a validated ID.
 * @param index - Position in the response items array for validation diagnostics.
 * @param language - Requested language. Omit to use the original title and description.
 * @returns Parsed metadata or a response validation error with the affected field's location.
 * @throws Propagates exceptions thrown by property access on the supplied input.
 */
const parseVideoItem = (
  item: { readonly id: string },
  index: number,
  language?: string,
): Result<VideoMetadata> => {
  const details = videoDetailsSchema.safeParse(item)
  if (!details.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(details.error, ['items', index]) },
    })
  }

  const { snippet, contentDetails, statistics, liveStreamingDetails } = details.data
  // Prefer localized text if requested and fall back per field.
  const localized = language === undefined ? undefined : snippet?.localized
  const liveStatus = snippet?.liveBroadcastContent ?? null
  const durationSeconds = contentDetails?.duration ?? null
  // Live and upcoming streams may report a zero duration while the length is unknown.
  // Keep known durations for upcoming streams and zero durations for ordinary videos.
  const isUnsettledLiveDuration =
    (liveStatus === 'live' || liveStatus === 'upcoming') && durationSeconds === 0

  return success({
    videoId: item.id,
    // Preserve empty strings and zero seconds.
    title: localized?.title ?? snippet?.title ?? null,
    channelId: snippet?.channelId ?? null,
    channelTitle: snippet?.channelTitle ?? null,
    description: localized?.description ?? snippet?.description ?? null,
    // The timestamp schema already converted this value to UTC.
    publishedAt: snippet?.publishedAt ?? null,
    // The duration schema already converted the value to seconds.
    durationSeconds: isUnsettledLiveDuration ? null : durationSeconds,
    // A missing snippet bypasses the thumbnail schema, so supply its default here.
    thumbnails: snippet?.thumbnails ?? [],
    // Build the canonical watch URL from the verified ID.
    normalizedVideoUrl: `https://www.youtube.com/watch?v=${item.id}`,
    // Always include each statistics and live timing field, even when the parent is absent.
    statistics: {
      viewCount: statistics?.viewCount ?? null,
      likeCount: statistics?.likeCount ?? null,
      commentCount: statistics?.commentCount ?? null,
    },
    // The caption schema already converted the API string to a boolean.
    hasManualCaptions: contentDetails?.caption ?? null,
    defaultLanguage: snippet?.defaultLanguage ?? null,
    defaultAudioLanguage: snippet?.defaultAudioLanguage ?? null,
    liveStatus,
    liveStreamingDetails: {
      scheduledStartTime: liveStreamingDetails?.scheduledStartTime ?? null,
      actualStartTime: liveStreamingDetails?.actualStartTime ?? null,
      actualEndTime: liveStreamingDetails?.actualEndTime ?? null,
    },
    // Missing and explicitly empty tag lists both produce an empty array.
    tags: snippet?.tags ?? [],
  })
}

/**
 * Validates a batch response and associates each returned ID with its metadata or parsing failure.
 *
 * @remarks
 * Malformed envelopes, invalid IDs, unexpected IDs, and duplicate IDs fail the batch. Requested
 * videos absent from the response have no map entry.
 * Once IDs are matched, malformed fields fail only the corresponding video. Issues contain field
 * locations and fixed descriptions.
 *
 * @param data - Unvalidated JSON response.
 * @param videosRequest - Original IDs and optional requested language.
 * @returns Results in API order, including an empty map for an empty items array, or a request-wide
 * validation failure.
 * @throws Propagates exceptions thrown by property access on the supplied input.
 */
export const parseVideosResponse = (
  data: unknown,
  { videoIds, language }: VideosRequest,
): Result<ReadonlyMap<string, Result<VideoMetadata>>> => {
  const result = videosResponseSchema.safeParse(data)
  if (!result.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(result.error) },
    })
  }

  // Collect ID mismatches before inserting into the map to avoid overwrites or unexpected entries.
  const requestedIds = new Set(videoIds)
  const seenIds = new Set<string>()
  const details: { path: string; message: string }[] = []
  for (const [index, item] of result.data.items.entries()) {
    const path = formatIssuePath(['items', index, 'id'])
    if (!requestedIds.has(item.id)) {
      details.push({ path, message: 'Video ID was not requested' })
    }
    if (seenIds.has(item.id)) {
      details.push({ path, message: 'Duplicate video ID in response' })
    }
    seenIds.add(item.id)
  }
  if (details.length > 0) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, { params: { details } })
  }

  // After matching IDs, validate the remaining fields independently for each video.
  const videos = new Map<string, Result<VideoMetadata>>()
  for (const [index, item] of result.data.items.entries()) {
    videos.set(item.id, parseVideoItem(item, index, language))
  }
  return success(videos)
}
