import { z } from 'zod'

/** Default page size when the initial playlist request omits pageSize. */
export const DEFAULT_PLAYLIST_PAGE_SIZE = 50

/**
 * Pagination fields shared by the playlist tools. Each input schema validates their combination.
 */
export const playlistPaginationInputFields = {
  pageSize: z
    .int()
    .min(1)
    .max(50)
    .describe(`Maximum items per page. First page only. Defaults to ${DEFAULT_PLAYLIST_PAGE_SIZE}.`)
    .exactOptional(),
  cursor: z
    .string()
    .describe('The nextCursor from the previous page of this tool, passed unchanged.')
    .exactOptional(),
}
