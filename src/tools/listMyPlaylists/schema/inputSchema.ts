import { z } from 'zod'

import { playlistPaginationInputFields } from '#src/tools/playlistPagination/inputFields'

/** 自分の再生リストの初回入力，または同じ一覧の続きの入力． */
export type ListMyPlaylistsInput =
  | { readonly pageSize?: number; readonly cursor?: never }
  | { readonly pageSize?: never; readonly cursor: string }

/**
 * 初回は引数なしか pageSize のみ，続きは cursor のみを受け付ける．
 *
 * @example
 * 先頭から既定の件数（最大 50 件）で読む．
 * ```json
 * {}
 * ```
 *
 * @example
 * 先頭から最大 3 件ずつ読む．
 * ```json
 * { "pageSize": 3 }
 * ```
 *
 * @example
 * 前の応答の `nextCursor` が `"my-lists-page-2"` だった場合の続き．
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
