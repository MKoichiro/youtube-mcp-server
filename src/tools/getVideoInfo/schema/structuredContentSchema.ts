import { z } from 'zod'

/**
 * Validates public video metadata after API response parsing. All fields except description,
 * descriptionTruncated, and tags are required.
 *
 * @remarks
 * Missing values use null or an empty thumbnail array. Dates, IDs, URLs, and decimal counts are
 * already normalized by the API parser.
 * The description and its truncation flag must occur together. A null description cannot be
 * truncated. These refinements are checked at runtime.
 *
 * @example
 * ```ts
 * videoInfoSchema.parse({
 *   videoId: 'dQw4w9WgXcQ', title: null, channelId: null, channelTitle: null,
 *   publishedAt: null, durationSeconds: null, thumbnails: [],
 *   normalizedVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
 *   statistics: { viewCount: null, likeCount: null, commentCount: null },
 *   hasManualCaptions: null, defaultLanguage: null, defaultAudioLanguage: null, liveStatus: null,
 *   liveStreamingDetails: { scheduledStartTime: null, actualStartTime: null, actualEndTime: null },
 *   retrievedAt: '2026-01-01T00:00:00Z',
 * })
 * ```
 */
export const videoInfoSchema = z
  .object({
    /** Video ID, validated by the API parser as an 11-character string. */
    videoId: z.string(),
    /** Video title, or null when unavailable. */
    title: z.string().nullable(),
    /** Publishing channel ID, or null when unavailable. */
    channelId: z.string().nullable(),
    /** Publishing channel name, or null when unavailable. */
    channelTitle: z.string().nullable(),
    /** UTC publication timestamp in ISO 8601 format, or null when unavailable. */
    publishedAt: z
      .string()
      .nullable()
      .describe('Publication date and time in UTC ISO 8601 format.'),
    /**
     * Duration in whole seconds, or null when unavailable or unknown for a live or upcoming stream.
     */
    durationSeconds: z
      .number()
      .int()
      .nonnegative()
      .nullable()
      .describe(
        'Duration in seconds. Null when unavailable, or for live and upcoming streams whose length is not known yet.',
      ),
    /**
     * Thumbnail candidates supplied in this response. An empty array indicates that none were
     * supplied.
     */
    thumbnails: z.array(
      z.object({
        /** Thumbnail URL. */
        url: z.string(),
        /** Width in pixels, or null when unavailable. */
        width: z.number().int().nonnegative().nullable(),
        /** Height in pixels, or null when unavailable. */
        height: z.number().int().nonnegative().nullable(),
      }),
    ),
    /** YouTube watch URL constructed from the normalized ID. */
    normalizedVideoUrl: z.string(),
    /** View, like, and comment counts as decimal strings. An unavailable count is null. */
    statistics: z
      .object({
        viewCount: z.string().nullable(),
        likeCount: z.string().nullable(),
        commentCount: z.string().nullable(),
      })
      .describe(
        'View, like, and comment counts as decimal strings. ' +
          'A count is null when YouTube does not return it, for example commentCount when comments are disabled.',
      ),
    /** Whether manual captions exist, or null when unavailable. */
    hasManualCaptions: z
      .boolean()
      .nullable()
      .describe(
        'Whether the video has captions other than auto-generated ones. ' +
          'False does not mean that auto-generated captions are unavailable.',
      ),
    /** Default language of the title and description, or null when unavailable. */
    defaultLanguage: z
      .string()
      .nullable()
      .describe(
        'Default language of the video title and description. It is not the language of the returned text.',
      ),
    /** Default audio language, or null when unavailable. */
    defaultAudioLanguage: z.string().nullable().describe('Default audio language of the video.'),
    /** Live broadcast status, or null when unavailable. */
    liveStatus: z
      .enum(['none', 'upcoming', 'live'])
      .nullable()
      .describe(
        'Live broadcast status. "none" is used both for regular videos and for live streams that have ended. ' +
          'Use liveStreamingDetails.actualEndTime to tell them apart.',
      ),
    /**
     * Scheduled start, actual start, and end in UTC ISO 8601 format. Unavailable times are null.
     */
    liveStreamingDetails: z
      .object({
        scheduledStartTime: z.string().nullable(),
        actualStartTime: z.string().nullable(),
        actualEndTime: z.string().nullable(),
      })
      .describe(
        'Scheduled start, actual start, and actual end times of a live stream in UTC ISO 8601 format. ' +
          'All are null for videos that are not live streams.',
      ),
    /**
     * Description after applying the input limit. Null when unavailable and omitted when the limit
     * is zero.
     */
    description: z.string().nullable().optional(),
    /** Whether the server shortened the description. Present together with the description. */
    descriptionTruncated: z.boolean().optional(),
    /**
     * Requested tags, or an empty array if there are none. Omitted when the input does not request
     * tags.
     */
    tags: z.array(z.string()).optional(),
    /** UTC ISO 8601 retrieval time shared by results from the same API response. */
    retrievedAt: z.string(),
  })
  .superRefine(({ description, descriptionTruncated }, ctx) => {
    if ((description === undefined) !== (descriptionTruncated === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['descriptionTruncated'],
        message: 'Expected description and descriptionTruncated to be provided together',
      })
    }

    if (description === null && descriptionTruncated === true) {
      ctx.addIssue({
        code: 'custom',
        path: ['descriptionTruncated'],
        message: 'Expected descriptionTruncated to be false when description is null',
      })
    }
  })

/**
 * Validates the public error for an invalid reference or malformed video.
 *
 * @remarks
 * The code and message come from the application error. The original input is carried separately by
 * the result item.
 *
 * @example
 * ```ts
 * videoResultErrorSchema.parse({ code: 2001, message: 'Invalid video reference' })
 * ```
 */
const videoResultErrorSchema = z.object({
  /** Public error code. */
  code: z.number().int(),
  /** Public message without the input URL or ID. */
  message: z.string(),
})

/**
 * Validates the outcome for one original input. The result and error cannot both hold a value.
 *
 * @remarks
 * An omitted API item has null for both. A failed input has a null result and a public error.
 *
 * @example
 * ```ts
 * videoResultItemSchema.parse({ input: 'dQw4w9WgXcQ', result: null, error: null })
 * ```
 */
export const videoResultItemSchema = z.union([
  z.object({
    /** Original reference before normalization. */
    input: z.string(),
    /** Public metadata for this input. */
    result: videoInfoSchema,
    error: z.null(),
  }),
  z.object({
    /** Original reference before normalization. */
    input: z.string(),
    result: z.null(),
    /** Per-input error, or null when the API omitted the video. */
    error: videoResultErrorSchema.nullable(),
  }),
])

/**
 * Validates a successful response in input order, including duplicates and unavailable videos.
 *
 * @remarks
 * Request-wide failures have no structured content.
 *
 * @example
 * ```ts
 * getVideoInfoOutputSchema.parse([{ input: 'dQw4w9WgXcQ', result: null, error: null }])
 * ```
 */
export const getVideoInfoOutputSchema = z.array(videoResultItemSchema)

/**
 * Metadata for one input, derived from the public output schema.
 *
 * @useDeclaredType
 */
export type VideoInfo = z.output<typeof videoInfoSchema>

/**
 * Public result for one input, derived from the output schema.
 *
 * @useDeclaredType
 */
export type VideoResultItem = z.output<typeof videoResultItemSchema>
