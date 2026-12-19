import { z } from 'zod'

import { descriptionConstraints } from '#src/tools/channelDescription/outputFields'
import { channelInfoSchema } from '#src/tools/channelInfo/channelInfoSchema'

/**
 * The single channel selected for this authorization, including owner-only fields.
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
 *   "status": { "privacyStatus": null, "madeForKids": null },
 *   "ownerOnly": { "longUploadsStatus": "allowed", "selfDeclaredMadeForKids": false, "likedVideosPlaylistId": "LL" }
 * }
 * ```
 */
export const getMyChannelInfoOutputSchema = channelInfoSchema
  .safeExtend({
    ownerOnly: z.strictObject({
      longUploadsStatus: z
        .string()
        .nullable()
        .describe('Eligibility to upload videos longer than 15 minutes.'),
      selfDeclaredMadeForKids: z
        .boolean()
        .nullable()
        .describe('Audience setting declared by the owner.'),
      likedVideosPlaylistId: z
        .string()
        .min(1)
        .nullable()
        .describe('Liked videos playlist ID, if available.'),
    }),
  })
  .meta(descriptionConstraints)

/**
 * Owner-visible details after identity and selection checks.
 *
 * @useDeclaredType
 */
export type GetMyChannelInfoResult = z.output<typeof getMyChannelInfoOutputSchema>
