import { z } from 'zod'

import { playlistPaginationInputFields } from '#src/tools/playlistPagination/inputFields'

/** First page of a regular listing, or its continuation. */
export type ListPlaylistItemsPageInput =
  | {
      readonly playlist: string
      readonly pageSize?: number
      readonly cursor?: never
      readonly match?: never
    }
  | {
      readonly cursor: string
      readonly playlist?: never
      readonly pageSize?: never
      readonly match?: never
    }

/** A regular page request or a search for all occurrences of the specified videos. */
export type ListPlaylistItemsInput =
  | ListPlaylistItemsPageInput
  | {
      readonly playlist: string
      readonly match: string[]
      readonly pageSize?: never
      readonly cursor?: never
    }

/**
 * Accepts a first page, a search by video references, or a continuation cursor.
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
 * Find every occurrence of the specified videos in one response.
 * ```json
 * { "playlist": "PLstudy", "match": ["01234567890", "https://youtu.be/AAAAAAAAAAA"] }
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
    match: z
      .array(z.string())
      .min(1)
      .max(10)
      .describe('One to ten video IDs or URLs to find throughout this playlist.')
      .exactOptional(),
  })
  .refine(
    (input): input is ListPlaylistItemsInput =>
      input.cursor !== undefined
        ? input.playlist === undefined && input.pageSize === undefined && input.match === undefined
        : input.playlist !== undefined &&
          (input.match === undefined || input.pageSize === undefined),
    {
      error: 'Pass playlist with optional pageSize or match, or pass cursor alone.',
    },
  )
  .meta({
    if: { required: ['cursor'] },
    then: { maxProperties: 1 },
    else: { required: ['playlist'], not: { required: ['pageSize', 'match'] } },
  })
