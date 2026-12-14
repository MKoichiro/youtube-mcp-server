import { z } from 'zod'

import { CHANNEL_ID_REGEX } from '#src/channelReference'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { searchBroadcastContentSchema, searchResultUrl } from '#src/searchResult'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * Selects the resource's own ID by the nested kind, independently of the publishing channel.
 *
 * @example
 * ```ts
 * searchResourceSchema.parse({ kind: 'youtube#video', videoId: 'KyotoWalk01' })
 * searchResourceSchema.parse({ kind: 'youtube#channel', channelId: 'UCabcdefghijklmnopqrstuv' })
 * searchResourceSchema.parse({ kind: 'youtube#playlist', playlistId: 'PLstudy' })
 * ```
 */
const searchResourceSchema = z.discriminatedUnion('kind', [
  z
    .object({ kind: z.literal('youtube#video'), videoId: z.string().regex(VIDEO_ID_REGEX) })
    .transform(({ videoId }) => ({ type: 'video' as const, id: videoId })),
  z
    .object({ kind: z.literal('youtube#channel'), channelId: z.string().regex(CHANNEL_ID_REGEX) })
    .transform(({ channelId }) => ({ type: 'channel' as const, id: channelId })),
  z
    .object({
      kind: z.literal('youtube#playlist'),
      playlistId: z.string().regex(PLAYLIST_ID_REGEX),
    })
    .transform(({ playlistId }) => ({ type: 'playlist' as const, id: playlistId })),
])

/**
 * Reads one candidate and keeps all thumbnail size names. Missing display fields become null,
 * except for the thumbnail map, which defaults to an empty object.
 *
 * @example
 * ```ts
 * searchResultSchema.parse({
 *   id: { kind: 'youtube#video', videoId: 'KyotoWalk01' },
 *   snippet: { description: '', thumbnails: { medium: { url: 'https://example.com/image.jpg' } } },
 * })
 * ```
 */
export const searchResultSchema = z
  .object({
    id: searchResourceSchema,
    snippet: z
      .object({
        title: z.string().nullish(),
        description: z.string().nullish(),
        channelId: z.string().regex(CHANNEL_ID_REGEX).nullish(),
        channelTitle: z.string().nullish(),
        publishedAt: z.iso.datetime({ offset: true }).nullish(),
        // A new string value means unknown status. Other JSON types are malformed.
        liveBroadcastContent: z
          .string()
          .transform((value) => searchBroadcastContentSchema.safeParse(value).data ?? null)
          .nullish(),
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
  })
  .transform(({ id: resource, snippet }) => ({
    ...resource,
    url: searchResultUrl(resource.type, resource.id),
    title: snippet?.title ?? null,
    description: snippet?.description ?? null,
    channelId: snippet?.channelId ?? null,
    channelTitle: snippet?.channelTitle ?? null,
    publishedAt: snippet?.publishedAt ?? null,
    liveBroadcastContent: snippet?.liveBroadcastContent ?? null,
    thumbnails: snippet?.thumbnails ?? {},
  }))
