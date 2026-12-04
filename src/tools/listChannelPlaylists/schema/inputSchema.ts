import { z } from 'zod'

import { playlistPaginationInputFields } from '#src/tools/playlistPagination/inputFields'

/** First page of a channel's public playlists, or a continuation of the same listing. */
export type ListChannelPlaylistsInput =
  | { readonly channel: string; readonly pageSize?: number; readonly cursor?: never }
  | { readonly cursor: string; readonly channel?: never; readonly pageSize?: never }

/**
 * Accepts a channel reference for the first page or a cursor for the next page.
 *
 * @example
 * Read a page of up to 20 playlists by handle.
 * ```json
 * { "channel": "@YouTubeCreators", "pageSize": 20 }
 * ```
 *
 * @example
 * Continue with the nextCursor from the previous response.
 * ```json
 * { "cursor": "channel-playlists-page-2" }
 * ```
 */
export const listChannelPlaylistsInputSchema = z
  .strictObject({
    channel: z
      .string()
      .describe('A YouTube channel ID, channel URL, or @handle for the first page.')
      .exactOptional(),
    pageSize: playlistPaginationInputFields.pageSize,
    cursor: playlistPaginationInputFields.cursor.unwrap().min(1).exactOptional(),
  })
  .refine(
    (input): input is ListChannelPlaylistsInput =>
      input.cursor === undefined
        ? input.channel !== undefined
        : input.channel === undefined && input.pageSize === undefined,
    { error: 'Pass channel with optional pageSize, or pass cursor alone.' },
  )
  .meta({
    if: { required: ['cursor'] },
    then: { maxProperties: 1 },
    else: { required: ['channel'] },
  })
