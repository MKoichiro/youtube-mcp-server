import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * Validates a nonempty YouTube page token. Null or omission denotes the last page.
 *
 * @example
 * ```ts
 * nextPageTokenSchema.parse('page-2')
 * ```
 */
const nextPageTokenSchema = z.string().min(1).nullish()

/**
 * Converts a playlists.list response to ordered playlists and the next token.
 *
 * @example
 * ```ts
 * myPlaylistsResponseSchema.parse({ items: [{ id: 'PL123', contentDetails: { itemCount: 0 } }] })
 * // { playlists: [{ playlistId: 'PL123', title: null, itemCount: 0 }], nextPageToken: null }
 * ```
 */
const myPlaylistsResponseSchema = z
  .object({
    items: z.array(
      z.object({
        id: z.string().regex(PLAYLIST_ID_REGEX).nullish(),
        snippet: z.object({ title: z.string().nullish() }).nullish(),
        contentDetails: z.object({ itemCount: z.int().nonnegative().nullish() }).nullish(),
      }),
    ),
    nextPageToken: nextPageTokenSchema,
  })
  .transform(({ items, nextPageToken }) => ({
    playlists: items.map(({ id, snippet, contentDetails }) => ({
      playlistId: id ?? null,
      title: snippet?.title ?? null,
      itemCount: contentDetails?.itemCount ?? null,
    })),
    nextPageToken: nextPageToken ?? null,
  }))

/**
 * Converts a playlistItems.list response to ordered items and the next token.
 *
 * @example
 * ```ts
 * playlistItemsResponseSchema.parse({ items: [{ id: 'item-A', snippet: { position: 0 } }] })
 * // { items: [{ playlistItemId: 'item-A', playlistPosition: 1, videoId: null, title: null }], nextPageToken: null }
 * ```
 */
const playlistItemsResponseSchema = z
  .object({
    items: z.array(
      z.object({
        id: z.string().min(1).nullish(),
        snippet: z
          .object({
            position: z
              .int()
              .nonnegative()
              .max(Number.MAX_SAFE_INTEGER - 1)
              .nullish(),
            title: z.string().nullish(),
            resourceId: z.object({ videoId: z.string().regex(VIDEO_ID_REGEX).nullish() }).nullish(),
          })
          .nullish(),
      }),
    ),
    nextPageToken: nextPageTokenSchema,
  })
  .transform(({ items, nextPageToken }) => ({
    items: items.map(({ id, snippet }) => ({
      playlistItemId: id ?? null,
      playlistPosition: snippet?.position == null ? null : snippet.position + 1,
      videoId: snippet?.resourceId?.videoId ?? null,
      title: snippet?.title ?? null,
    })),
    nextPageToken: nextPageToken ?? null,
  }))

/**
 * Validated and transformed page from playlists.list.
 *
 * @useDeclaredType
 */
export type MyPlaylistsApiPage = z.output<typeof myPlaylistsResponseSchema>

/**
 * Validated and transformed page from playlistItems.list.
 *
 * @useDeclaredType
 */
export type PlaylistItemsApiPage = z.output<typeof playlistItemsResponseSchema>

/**
 * Validates one listing response and records the location of any malformed value.
 *
 * @typeParam Page - Parsed page produced by the schema.
 * @param schema - Response schema for the requested API method.
 * @param data - Unvalidated JSON response.
 * @returns The parsed page or error 3006 with the validation issue's location and description.
 * @throws Propagates exceptions thrown by property access on the supplied input.
 */
const parsePlaylistPage = <Page>(schema: z.ZodType<Page>, data: unknown): Result<Page> => {
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }
  return success(parsed.data)
}

/**
 * Reads one page of playlists owned by the active channel.
 *
 * @param data - Unvalidated playlists.list response body.
 * @returns Playlist IDs, titles, counts, and the next token, or a response validation failure.
 * @throws Propagates exceptions thrown by property access on the supplied input.
 */
export const parseMyPlaylistsResponse = (data: unknown) =>
  parsePlaylistPage(myPlaylistsResponseSchema, data)

/**
 * Reads one page of playlist items, preserving order and duplicates.
 *
 * @param data - Unvalidated playlistItems.list response body.
 * @returns Item IDs, one-based positions, video IDs, titles, and the next token, or a response
 * validation failure.
 * @throws Propagates exceptions thrown by property access on the supplied input.
 */
export const parsePlaylistItemsResponse = (data: unknown) =>
  parsePlaylistPage(playlistItemsResponseSchema, data)
