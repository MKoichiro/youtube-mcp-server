import { z } from 'zod'

import { VIDEO_ID_REGEX } from '#src/videoId'

import {
  captionSchema,
  dateTimeSchema,
  durationSchema,
  statisticCountSchema,
  thumbnailsSchema,
} from './videoValueSchemas.ts'

/**
 * Accepts text, null, or omission. Empty strings are preserved.
 *
 * @example
 * ```ts
 * nullishTextSchema.parse('') // ''
 * ```
 */
const nullishTextSchema = z.string({ error: 'Expected a string or null' }).nullish()

/**
 * Validates titles and descriptions localized for the requested language. YouTube may return
 * original text when translations are unavailable.
 *
 * @example
 * ```ts
 * localizedSchema.parse({ title: 'Introduction' })
 * ```
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#snippet.localized}
 */
const localizedSchema = z
  .object(
    { title: nullishTextSchema, description: nullishTextSchema },
    { error: 'Expected a localized object or null' },
  )
  .nullish()

/**
 * Validates a provided broadcast state against the three API values. Missing or null states are
 * allowed.
 *
 * @example
 * ```ts
 * liveBroadcastContentSchema.parse('upcoming')
 * ```
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/videos#snippet.liveBroadcastContent}
 */
const liveBroadcastContentSchema = z
  .enum(['none', 'upcoming', 'live'], { error: 'Expected "none", "upcoming", "live", or null' })
  .nullish()

/**
 * Validates basic metadata and normalizes publication times and thumbnails.
 *
 * @example
 * ```ts
 * snippetSchema.parse({ title: 'Introduction' }) // { title: 'Introduction', thumbnails: [] }
 * ```
 */
const snippetSchema = z
  .object(
    {
      title: nullishTextSchema,
      description: nullishTextSchema,
      channelId: nullishTextSchema,
      channelTitle: nullishTextSchema,
      publishedAt: dateTimeSchema,
      thumbnails: thumbnailsSchema,
      localized: localizedSchema,
      tags: z
        .array(z.string({ error: 'Expected a string' }), { error: 'Expected an array or null' })
        .nullish(),
      defaultLanguage: nullishTextSchema,
      defaultAudioLanguage: nullishTextSchema,
      liveBroadcastContent: liveBroadcastContentSchema,
    },
    { error: 'Expected a snippet object or null' },
  )
  .nullish()

/**
 * Converts API duration and caption fields into seconds and booleans.
 *
 * @example
 * ```ts
 * contentDetailsSchema.parse({ duration: 'PT1M', caption: 'false' }) // { duration: 60, caption: false }
 * ```
 */
const contentDetailsSchema = z
  .object(
    { duration: durationSchema, caption: captionSchema },
    { error: 'Expected a contentDetails object or null' },
  )
  .nullish()

/**
 * Validates available counts as decimal strings. Missing and null fields are accepted.
 *
 * @example
 * ```ts
 * statisticsSchema.parse({ viewCount: '42', likeCount: null })
 * ```
 */
const statisticsSchema = z
  .object(
    {
      viewCount: statisticCountSchema.nullish(),
      likeCount: statisticCountSchema.nullish(),
      commentCount: statisticCountSchema.nullish(),
    },
    { error: 'Expected a statistics object or null' },
  )
  .nullish()

/**
 * Normalizes live timing fields to UTC. Ordinary videos may omit the entire object.
 *
 * @example
 * ```ts
 * liveStreamingDetailsSchema.parse({ actualStartTime: '2024-01-01T09:00:00+09:00' }) // UTC midnight
 * ```
 */
const liveStreamingDetailsSchema = z
  .object(
    {
      scheduledStartTime: dateTimeSchema,
      actualStartTime: dateTimeSchema,
      actualEndTime: dateTimeSchema,
    },
    { error: 'Expected a liveStreamingDetails object or null' },
  )
  .nullish()

/**
 * Validates non-ID fields individually for each video. Missing or null optional values are accepted
 * and unknown fields are stripped.
 *
 * @remarks
 * A malformed field fails only the video containing it.
 *
 * @example
 * ```ts
 * videoDetailsSchema.parse({ contentDetails: { duration: 'PT2S' } }) // { contentDetails: { duration: 2 } }
 * ```
 */
export const videoDetailsSchema = z.object({
  snippet: snippetSchema,
  contentDetails: contentDetailsSchema,
  statistics: statisticsSchema,
  liveStreamingDetails: liveStreamingDetailsSchema,
})

/**
 * Validates the ID for matching an item to an input. Preserves the remaining fields for separate
 * validation.
 *
 * @example
 * ```ts
 * videoItemSchema.parse({ id: 'dQw4w9WgXcQ', snippet: { title: 'Introduction' } })
 * ```
 */
const videoItemSchema = z.looseObject(
  {
    id: z
      .string({ error: 'Expected an 11-character video ID' })
      .regex(VIDEO_ID_REGEX, { error: 'Expected an 11-character video ID' }),
  },
  { error: 'Expected a video object' },
)

/**
 * Validates the response envelope and every video ID. An empty items array is valid.
 *
 * @remarks
 * A malformed ID fails the whole response. The parser matches requested IDs and validates each
 * video's remaining fields separately.
 *
 * @example
 * ```ts
 * videosResponseSchema.parse({ items: [{ id: 'dQw4w9WgXcQ' }] })
 * ```
 */
export const videosResponseSchema = z.object(
  { items: z.array(videoItemSchema, { error: 'Expected an array' }) },
  { error: 'Expected a response object' },
)
