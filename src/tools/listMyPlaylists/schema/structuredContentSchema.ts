import { z } from 'zod'

/**
 * `list-my-playlists` の成功応答で structuredContent に返す 1 ページ．
 * 各行の 3 キーは必須で，取得できない値には null を入れる．
 * itemCount はリスト全体の収録本数で，0 は空のリスト，null は本数不明を表す．
 *
 * @example
 * 空のリストと本数不明のリストを含み，続きがあるページ．
 * ```json
 * {
 *   "playlists": [
 *     { "playlistId": "PL1234567890abcdefghijklmnopqrstuv", "title": "復習用", "itemCount": 0 },
 *     { "playlistId": null, "title": "勉強用", "itemCount": null }
 *   ],
 *   "nextCursor": "my-lists-page-2"
 * }
 * ```
 *
 * @example
 * 所有するリストが 1 件もない場合の成功ページ．
 * ```json
 * { "playlists": [], "nextCursor": null }
 * ```
 */
export const listMyPlaylistsOutputSchema = z.strictObject({
  playlists: z
    .array(
      z.strictObject({
        playlistId: z.string().nullable().describe('The playlist ID, or null when unavailable.'),
        title: z.string().nullable().describe('The playlist title, or null when unavailable.'),
        itemCount: z
          .int()
          .nonnegative()
          .nullable()
          .describe('Total items in the playlist, or null when unknown.'),
      }),
    )
    .describe('Playlists owned by the active channel, in YouTube response order.'),
  nextCursor: z.string().nullable().describe('Cursor for the next page, or null on the last page.'),
})

/** 自分の再生リスト一覧の成功ページ． */
export type ListMyPlaylistsPage = z.output<typeof listMyPlaylistsOutputSchema>
