import { z } from 'zod'

import { playlistPaginationInputFields } from '#src/tools/playlistPagination/inputFields'

/** Initial arguments for listing owned playlists or a continuation of the same listing. */
export type ListMyPlaylistsInput =
  | { readonly pageSize?: number; readonly cursor?: never }
  | { readonly pageSize?: never; readonly cursor: string }

/**
 * Accepts an empty object or only pageSize for the first page, and only cursor for a continuation.
 *
 * @example
 * Start with the default page size of 50.
 * ```json
 * {}
 * ```
 *
 * @example
 * Read up to three playlists per page.
 * ```json
 * { "pageSize": 3 }
 * ```
 *
 * @example
 * Continue with the cursor from the previous response.
 * ```json
 * { "cursor": "my-lists-page-2" }
 * ```
 */
export const listMyPlaylistsInputSchema = z
  .strictObject(playlistPaginationInputFields)
  .refine(
    (input): input is ListMyPlaylistsInput =>
      input.cursor === undefined || input.pageSize === undefined,
    { error: 'Pass pageSize only for the first page, or pass cursor alone to continue.' },
  )
  .meta({ maxProperties: 1 })
