import { z } from 'zod'

import { playlistPaginationInputFields } from '#src/tools/playlistPagination/inputFields'

/** Initial arguments for listing a playlist's items or a continuation of the same listing. */
export type ListPlaylistItemsInput =
  | { readonly playlist: string; readonly pageSize?: number; readonly cursor?: never }
  | { readonly playlist?: never; readonly pageSize?: never; readonly cursor: string }

/**
 * Accepts a playlist and optional page size for the first page, or only a cursor for a continuation.
 *
 * @example
 * Start with a playlist ID.
 * ```json
 * { "playlist": "PL1234567890abcdefghijklmnopqrstuv" }
 * ```
 *
 * @example
 * Request up to three items from the same playlist by URL.
 * ```json
 * {
 *   "playlist": "https://www.youtube.com/playlist?list=PL1234567890abcdefghijklmnopqrstuv",
 *   "pageSize": 3
 * }
 * ```
 *
 * @example
 * Continue with the cursor from the previous response.
 * ```json
 * { "cursor": "videos-page-2" }
 * ```
 */
export const listPlaylistItemsInputSchema = z
  .strictObject({
    playlist: z
      .string()
      .describe('A YouTube playlist ID or playlist page URL for the first page.')
      .exactOptional(),
    ...playlistPaginationInputFields,
  })
  .refine(
    (input): input is ListPlaylistItemsInput =>
      input.cursor === undefined
        ? input.playlist !== undefined
        : input.playlist === undefined && input.pageSize === undefined,
    {
      error: 'Pass playlist and optional pageSize for the first page, or cursor alone to continue.',
    },
  )
  .meta({
    if: { required: ['cursor'] },
    then: { maxProperties: 1 },
    else: { required: ['playlist'] },
  })
