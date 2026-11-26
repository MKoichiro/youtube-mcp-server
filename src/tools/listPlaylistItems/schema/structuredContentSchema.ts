import { z } from 'zod'

/**
 * `list-playlist-items` の成功応答で structuredContent に返す 1 ページ．
 * playlistId は全ページに含める．収録項目の順序と重複を保ち，
 * 各行の videoId と title はどちらも必須とし，取得できない値には null を入れる．
 *
 * @example
 * 同じ動画が 2 回収録され，ID が不明な項目もあるページ．
 * ```json
 * {
 *   "playlistId": "PL1234567890abcdefghijklmnopqrstuv",
 *   "items": [
 *     { "videoId": "01234567890", "title": "演習" },
 *     { "videoId": null, "title": "補足" },
 *     { "videoId": "01234567890", "title": "演習" }
 *   ],
 *   "nextCursor": "videos-page-2"
 * }
 * ```
 *
 * @example
 * 空のリストを読み取った場合も，対象の ID を返す．
 * ```json
 * { "playlistId": "PL1234567890abcdefghijklmnopqrstuv", "items": [], "nextCursor": null }
 * ```
 */
export const listPlaylistItemsOutputSchema = z.strictObject({
  playlistId: z.string().describe('The normalized ID of the requested playlist.'),
  items: z
    .array(
      z.strictObject({
        videoId: z.string().nullable().describe('The YouTube video ID, or null when unavailable.'),
        title: z.string().nullable().describe('The video title, or null when unavailable.'),
      }),
    )
    .describe('Items in playlist order, including repeated entries.'),
  nextCursor: z.string().nullable().describe('Cursor for the next page, or null on the last page.'),
})

/** 指定した再生リストの収録項目の成功ページ． */
export type ListPlaylistItemsPage = z.output<typeof listPlaylistItemsOutputSchema>
