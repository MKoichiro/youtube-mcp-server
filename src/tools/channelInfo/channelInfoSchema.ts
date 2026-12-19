import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { searchResultUrl } from '#src/searchResult'
import {
  descriptionConstraints,
  descriptionFields,
  hasValidDescription,
} from '#src/tools/channelDescription/outputFields'
import { statisticCountSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'

/**
 * A translated title and its independently shortened description.
 *
 * @example
 * ```json
 * { "title": "Walks", "description": "Kyoto", "descriptionTruncated": false }
 * ```
 */
const translationSchema = z
  .strictObject({
    title: z.string().nullable(),
    ...descriptionFields,
  })
  .refine(hasValidDescription)
  .meta(descriptionConstraints)

/**
 * Channel details common to public and owner responses. Each count keeps its original digits.
 *
 * @example
 * ```json
 * {
 *   "channelId": "UCabcdefghijklmnopqrstuv",
 *   "channelUrl": "https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv",
 *   "title": "Walks", "publishedAt": null, "country": null, "defaultLanguage": null,
 *   "thumbnails": {}, "bannerExternalUrl": null, "unsubscribedTrailer": null,
 *   "topicCategories": [], "keywords": null, "relatedPlaylists": { "uploads": null },
 *   "statistics": { "subscriberCount": null, "hiddenSubscriberCount": null, "videoCount": "0", "viewCount": null },
 *   "status": { "privacyStatus": null, "madeForKids": null }
 * }
 * ```
 */
export const channelInfoSchema = z
  .strictObject({
    channelId: z.string().regex(CHANNEL_ID_REGEX),
    channelUrl: z.string().min(1),
    title: z.string().nullable().describe('Original channel title.'),
    ...descriptionFields,
    publishedAt: z.iso.datetime({ offset: true }).nullable().describe('Channel creation time.'),
    country: z.string().nullable(),
    defaultLanguage: z.string().nullable(),
    localizations: z
      .record(z.string(), translationSchema)
      .describe('Translations by language, only when requested.')
      .exactOptional(),
    thumbnails: z
      .record(
        z.string(),
        z.strictObject({
          url: z.string().min(1),
          width: z.int().nonnegative().nullable(),
          height: z.int().nonnegative().nullable(),
        }),
      )
      .describe('Channel icons by size name, with dimensions in pixels.'),
    bannerExternalUrl: z.string().nullable(),
    unsubscribedTrailer: z
      .string()
      .nullable()
      .describe('Video ID of the trailer for non-subscribers.'),
    topicCategories: z.array(z.string()),
    keywords: z
      .string()
      .nullable()
      .describe('Original keyword text, preserving quotes and spacing.'),
    statistics: z.strictObject({
      subscriberCount: statisticCountSchema
        .nullable()
        .describe('Rounded subscriber count, if visible.'),
      hiddenSubscriberCount: z.boolean().nullable(),
      videoCount: statisticCountSchema.nullable().describe('Number of public videos.'),
      viewCount: statisticCountSchema.nullable(),
    }),
    relatedPlaylists: z.strictObject({ uploads: z.string().nullable() }),
    status: z.strictObject({
      privacyStatus: z.string().nullable(),
      madeForKids: z.boolean().nullable(),
    }),
  })
  .refine(hasValidDescription)
  .refine(({ channelId, channelUrl }) => channelUrl === searchResultUrl('channel', channelId), {
    path: ['channelUrl'],
    error: 'The channel URL must match the channel ID.',
  })
  .meta(descriptionConstraints)

/**
 * Details shared by public and owner projections.
 *
 * @useDeclaredType
 */
export type ChannelInfo = z.output<typeof channelInfoSchema>
