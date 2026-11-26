import { z } from 'zod'

/** 一覧 Tool の初回入力で pageSize を省略したときに使う件数． */
export const DEFAULT_PLAYLIST_PAGE_SIZE = 50

/** 2 本の一覧 Tool で共有する入力項目．初回と続きの組み合わせは各 Tool が検証する． */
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
