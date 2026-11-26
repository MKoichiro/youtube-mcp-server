import { z } from 'zod'

import { playlistPaginationInputFields } from '#src/tools/playlistPagination/inputFields'

/** 指定した再生リストの初回入力，またはそのリストの続きの入力． */
export type ListPlaylistItemsInput =
  | { readonly playlist: string; readonly pageSize?: number; readonly cursor?: never }
  | { readonly playlist?: never; readonly pageSize?: never; readonly cursor: string }

/**
 * 初回は playlist と任意の pageSize，続きは cursor のみを受け付ける．
 *
 * @example
 * 再生リスト ID を指定して先頭から読む．
 * ```json
 * { "playlist": "PL1234567890abcdefghijklmnopqrstuv" }
 * ```
 *
 * @example
 * 同じリストを URL で指定し，先頭から最大 3 件ずつ読む．
 * ```json
 * {
 *   "playlist": "https://www.youtube.com/playlist?list=PL1234567890abcdefghijklmnopqrstuv",
 *   "pageSize": 3
 * }
 * ```
 *
 * @example
 * 前の応答の `nextCursor` が `"videos-page-2"` だった場合の続き．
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
