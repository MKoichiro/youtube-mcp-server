import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { searchBroadcastContentSchema, searchResultUrl } from '#src/searchResult'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * Display fields required on every result. Missing single values are null.
 *
 * @example
 * ```ts
 * resultFields.description.parse('')
 * resultFields.thumbnails.parse({ medium: { url: 'https://example.com/image.jpg', width: null, height: null } })
 * ```
 */
const resultFields = {
  url: z.string().min(1).describe('Canonical YouTube URL for this resource.'),
  title: z.string().nullable().describe('Resource title.'),
  description: z.string().nullable().describe('Description in the search result.'),
  channelId: z.string().regex(CHANNEL_ID_REGEX).nullable().describe('Publishing channel ID.'),
  channelTitle: z.string().nullable().describe('Publishing channel name.'),
  publishedAt: z.iso.datetime({ offset: true }).nullable().describe('Publication date and time.'),
  liveBroadcastContent: searchBroadcastContentSchema
    .nullable()
    .describe('Broadcast state. The value none is a known state. Null means unknown.'),
  thumbnails: z
    .record(
      z.string(),
      z.strictObject({
        url: z.string().min(1),
        width: z.int().nonnegative().nullable(),
        height: z.int().nonnegative().nullable(),
      }),
    )
    .describe('Images by size name, with dimensions in pixels. Empty when unavailable.'),
}

/**
 * Validates a public search page. Each ID belongs to the indicated resource type.
 * The exact URL-to-ID correspondence is checked at runtime.
 *
 * @example
 * ```json
 * {
 *   "items": [
 *     {
 *       "type": "video", "id": "KyotoWalk01", "url": "https://www.youtube.com/watch?v=KyotoWalk01",
 *       "title": "A walk", "description": "", "channelId": null, "channelTitle": null,
 *       "publishedAt": null, "liveBroadcastContent": "none", "thumbnails": {}
 *     }
 *   ],
 *   "regionCode": "JP", "pageInfo": { "totalResults": 1, "resultsPerPage": 1 }, "nextCursor": null
 * }
 * ```
 *
 * @example
 * ```json
 * {
 *   "items": [], "regionCode": null,
 *   "pageInfo": { "totalResults": null, "resultsPerPage": null }, "nextCursor": "next-search-page"
 * }
 * ```
 */
export const searchYoutubeOutputSchema = z.strictObject({
  items: z
    .array(
      z
        .discriminatedUnion('type', [
          z.strictObject({
            type: z.literal('video'),
            id: z.string().regex(VIDEO_ID_REGEX),
            ...resultFields,
          }),
          z.strictObject({
            type: z.literal('channel'),
            id: z.string().regex(CHANNEL_ID_REGEX),
            ...resultFields,
          }),
          z.strictObject({
            type: z.literal('playlist'),
            id: z.string().regex(PLAYLIST_ID_REGEX),
            ...resultFields,
          }),
        ])
        .refine(({ type, id, url }) => url === searchResultUrl(type, id), {
          path: ['url'],
          error: 'The URL must match the search result type and ID.',
        }),
    )
    .describe('Results in YouTube order. Each id identifies the resource itself.'),
  regionCode: z.string().nullable().describe('Viewing region returned by YouTube, if known.'),
  pageInfo: z.strictObject({
    totalResults: z.int().nonnegative().nullable().describe('Approximate total across all pages.'),
    resultsPerPage: z
      .int()
      .nonnegative()
      .nullable()
      .describe('Number of results reported by YouTube for this page.'),
  }),
  nextCursor: z
    .string()
    .min(1)
    .nullable()
    .describe('Cursor for the next page, or null on the last page.'),
})

/**
 * A successful search-youtube page with a public continuation cursor.
 *
 * @useDeclaredType
 */
export type SearchYoutubePage = z.output<typeof searchYoutubeOutputSchema>
