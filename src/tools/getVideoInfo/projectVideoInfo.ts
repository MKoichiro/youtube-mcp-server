import { truncateText } from '#lib/text/truncateText'
import type { VideoMetadata } from '#src/youtubeDataApi/videoInfo/types'

import type { ResolvedVideoOptions } from './resolveVideoOptions.ts'
import type { VideoInfo } from './schema/structuredContentSchema.ts'

/**
 * Selects the description fields to publish under a character limit.
 *
 * @param description - Full description, or null when unavailable.
 * @param maxChars - Zero omits the fields, minus one keeps the full text, and a positive value
 * limits its length.
 * @returns The description and truncation flag, or an empty object when the limit is zero.
 */
const projectDescription = (
  description: string | null,
  maxChars: number,
): Pick<VideoInfo, 'description' | 'descriptionTruncated'> => {
  if (maxChars === 0) {
    return {}
  }
  if (description === null || maxChars === -1) {
    return { description, descriptionTruncated: false }
  }

  const { text, truncated } = truncateText(description, maxChars)
  return { description: text, descriptionTruncated: truncated }
}

/**
 * Projects one video's metadata according to one input's options.
 *
 * @remarks
 * Copies nested objects and arrays so requests for the same ID can have independent results. Only
 * explicitly selected fields are exposed.
 * A full or unavailable description is never marked truncated. Tags are included only on request.
 *
 * @param metadata - Parsed metadata for one video.
 * @param options - Effective settings for this input.
 * @param retrievedAt - UTC ISO 8601 timestamp shared by results from the same retrieval.
 * @returns The public metadata for this input.
 */
export const projectVideoInfo = (
  metadata: VideoMetadata,
  options: ResolvedVideoOptions,
  retrievedAt: string,
): VideoInfo => ({
  videoId: metadata.videoId,
  title: metadata.title,
  channelId: metadata.channelId,
  channelTitle: metadata.channelTitle,
  publishedAt: metadata.publishedAt,
  durationSeconds: metadata.durationSeconds,
  thumbnails: metadata.thumbnails.map((thumbnail) => ({ ...thumbnail })),
  normalizedVideoUrl: metadata.normalizedVideoUrl,
  statistics: { ...metadata.statistics },
  hasManualCaptions: metadata.hasManualCaptions,
  defaultLanguage: metadata.defaultLanguage,
  defaultAudioLanguage: metadata.defaultAudioLanguage,
  liveStatus: metadata.liveStatus,
  liveStreamingDetails: { ...metadata.liveStreamingDetails },
  ...projectDescription(metadata.description, options.descriptionMaxChars),
  ...(options.tags ? { tags: [...metadata.tags] } : {}),
  retrievedAt,
})
