/**
 * URL and dimensions of a parsed thumbnail. All fields are present.
 *
 * @remarks
 * The URL is a nonempty string. Dimensions are nonnegative safe integers in pixels, or null when
 * missing.
 */
export type Thumbnail = {
  /** Thumbnail URL. */
  readonly url: string
  /** Width in pixels, or null when unavailable. */
  readonly width: number | null
  /** Height in pixels, or null when unavailable. */
  readonly height: number | null
}

/**
 * Required statistic fields. Each available count is an unsigned 64-bit decimal string.
 *
 * @remarks
 * A missing count is null. For example, the API omitted commentCount for a video with disabled
 * comments in a live API check on 2026-11-14.
 */
export type VideoStatistics = {
  /** View count, or null when unavailable. */
  readonly viewCount: string | null
  /** Like count, or null when unavailable. */
  readonly likeCount: string | null
  /** Comment count, or null when unavailable. */
  readonly commentCount: string | null
}

/**
 * Live broadcast state from snippet.liveBroadcastContent.
 *
 * @remarks
 * Both ordinary videos and ended streams use none. An actualEndTime identifies an ended stream.
 *
 * @inline
 */
export type LiveStatus = 'none' | 'upcoming' | 'live'

/** Required scheduled start, actual start, and actual end fields in UTC ISO 8601 format. */
export type LiveStreamingDetails = {
  /** Scheduled start time, or null when unavailable. */
  readonly scheduledStartTime: string | null
  /** Actual start time, or null when unavailable, including before the stream starts. */
  readonly actualStartTime: string | null
  /** Actual end time, or null when unavailable, including before the stream ends. */
  readonly actualEndTime: string | null
}

/**
 * Parsed and normalized API metadata for one video. All fields are present and generally use null
 * for unavailable values.
 *
 * @remarks
 * Thumbnails and tags use empty arrays. Statistics and live timing are always objects with nullable
 * fields. Parsing preserves the full text and all thumbnail candidates.
 * Fields are readonly because several input references can share the same parsed object.
 */
export type VideoMetadata = {
  /** Validated 11-character video ID. */
  readonly videoId: string
  /** Video title, or null when unavailable. */
  readonly title: string | null
  /** Publishing channel ID, or null when unavailable. */
  readonly channelId: string | null
  /** Publishing channel name, or null when unavailable. */
  readonly channelTitle: string | null
  /** Publication time as a UTC ISO 8601 string, or null when unavailable. */
  readonly publishedAt: string | null
  /**
   * Duration in seconds, or null when unavailable or when an upcoming or live stream has no known
   * length.
   */
  readonly durationSeconds: number | null
  /** Thumbnail candidates, or an empty array when none are supplied. */
  readonly thumbnails: readonly Thumbnail[]
  /** YouTube watch URL built from the video ID. */
  readonly normalizedVideoUrl: string
  /** View, like, and comment counts. */
  readonly statistics: VideoStatistics
  /** Whether the video has captions other than automatic captions. Null when unavailable. */
  readonly hasManualCaptions: boolean | null
  /**
   * Default language of the title and description, independent of any localization returned. Null
   * when unavailable.
   */
  readonly defaultLanguage: string | null
  /** Default audio language, or null when unavailable. */
  readonly defaultAudioLanguage: string | null
  /** Live broadcast state, or null when unavailable. */
  readonly liveStatus: LiveStatus | null
  /** Scheduled start, actual start, and actual end times. */
  readonly liveStreamingDetails: LiveStreamingDetails
  /** Full description before truncation, or null when unavailable. */
  readonly description: string | null
  /** Tags in API order, including duplicates. Empty when none are available. */
  readonly tags: readonly string[]
}

/** Normalized IDs and retrieval settings for one API call. */
export type VideosRequest = {
  /**
   * One or more normalized, deduplicated IDs. The tool separately tracks the original input order.
   */
  readonly videoIds: readonly string[]
  /** Preferred language for titles and descriptions. Omit to use the video's default. */
  readonly language?: string
  /**
   * Whether any valid input requires a description. Per-input truncation is applied after retrieval.
   */
  readonly includeDescription: boolean
  /** Whether any valid input requires tags. */
  readonly includeTags: boolean
}
