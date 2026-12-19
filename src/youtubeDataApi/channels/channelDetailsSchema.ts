import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { statisticCountSchema } from '#src/youtubeDataApi/videoInfo/videoValueSchemas'

/** Controls which optional display fields are requested and inspected. */
export interface ChannelDetailFields {
  readonly includeDescription: boolean
  readonly includeLocalizations: boolean
}

/**
 * Discards unsolicited values without validating their contents.
 *
 * @example
 * ```ts
 * ignoredFieldSchema.parse('unsolicited') // undefined
 * ```
 */
const ignoredFieldSchema = z
  .unknown()
  .transform(() => undefined)
  .optional()

/**
 * Reads the fields selected by a single channels.list request, dropping unsolicited properties.
 * Identity and page checks take place before this schema is applied to individual rows.
 *
 * @param fields - Whether to read descriptions and translations.
 * @param owner - Whether the request used the selected channel's authorization.
 * @returns A schema for a channel row with its original text and unrounded decimal counts.
 *
 * @example
 * ```ts
 * createChannelDetailsSchema({ includeDescription: true, includeLocalizations: false }, false)
 *   .parse({ id: 'UCabcdefghijklmnopqrstuv', snippet: { title: 'Walks', description: 'Kyoto' } })
 * ```
 */
export const createChannelDetailsSchema = (fields: ChannelDetailFields, owner: boolean) => {
  const text = {
    title: z.string().nullish(),
    description: fields.includeDescription ? z.string().nullish() : ignoredFieldSchema,
  }
  return z.object({
    id: z.string().regex(CHANNEL_ID_REGEX),
    snippet: z
      .object({
        ...text,
        publishedAt: z.iso.datetime({ offset: true }).nullish(),
        country: z.string().nullish(),
        defaultLanguage: z.string().nullish(),
        thumbnails: z
          .record(
            z.string(),
            z.object({
              url: z.string().min(1),
              width: z.int().nonnegative().nullable().default(null),
              height: z.int().nonnegative().nullable().default(null),
            }),
          )
          .nullish(),
      })
      .nullish(),
    localizations: fields.includeLocalizations
      ? z.record(z.string(), z.object(text)).nullish()
      : ignoredFieldSchema,
    brandingSettings: z
      .object({
        channel: z
          .object({
            keywords: z.string().nullish(),
            unsubscribedTrailer: z.string().nullish(),
          })
          .nullish(),
        image: z.object({ bannerExternalUrl: z.string().nullish() }).nullish(),
      })
      .nullish(),
    statistics: z
      .object({
        subscriberCount: statisticCountSchema.nullish(),
        hiddenSubscriberCount: z.boolean().nullish(),
        videoCount: statisticCountSchema.nullish(),
        viewCount: statisticCountSchema.nullish(),
      })
      .nullish(),
    contentDetails: z
      .object({
        relatedPlaylists: z
          .object({
            uploads: z.string().nullish(),
            likes: owner ? z.string().nullish() : ignoredFieldSchema,
          })
          .nullish(),
      })
      .nullish(),
    status: z
      .object({
        privacyStatus: z.string().nullish(),
        madeForKids: z.boolean().nullish(),
        longUploadsStatus: owner ? z.string().nullish() : ignoredFieldSchema,
        selfDeclaredMadeForKids: owner ? z.boolean().nullish() : ignoredFieldSchema,
      })
      .nullish(),
    topicDetails: z.object({ topicCategories: z.array(z.string()).nullish() }).nullish(),
  })
}

/**
 * Validated channel fields before display defaults and text limits are applied.
 *
 * @useDeclaredType
 */
export type ChannelMetadata = z.output<ReturnType<typeof createChannelDetailsSchema>>
