import { z } from 'zod'

import { PLAYLIST_ID_REGEX } from '#src/playlistId'

import { playlistPaginationInputFields } from './inputFields.ts'

const commonFields = {
  version: z.literal(1),
  channelId: z.string().regex(/^\S+$/u),
  pageSize: playlistPaginationInputFields.pageSize.unwrap(),
  pageToken: z.string().min(1),
}

/**
 * 各一覧 Tool が次ページを取得するための情報．収録項目一覧では playlistId も必須．
 *
 * @example
 * ```json
 * { "version": 1, "channelId": "UC123", "pageSize": 3, "pageToken": "next-page", "tool": "list-my-playlists" }
 * ```
 *
 * @example
 * ```json
 * {
 *   "version": 1,
 *   "channelId": "UC123",
 *   "pageSize": 3,
 *   "pageToken": "next-page",
 *   "tool": "list-playlist-items",
 *   "playlistId": "PL123"
 * }
 * ```
 */
export const playlistCursorSchema = z.discriminatedUnion('tool', [
  z.strictObject({ ...commonFields, tool: z.literal('list-my-playlists') }),
  z.strictObject({
    ...commonFields,
    tool: z.literal('list-playlist-items'),
    playlistId: z.string().regex(PLAYLIST_ID_REGEX),
  }),
])

/** 一覧カーソルの符号化前，または復元して形式を検証した後の内容． */
export type PlaylistCursorPayload = z.output<typeof playlistCursorSchema>

/**
 * カーソルの発行時と復元時の照合に使う文字列表現を作る．
 *
 * @param payload - `playlistCursorSchema` の検証を通り，スキーマの項目順に並んだ取得条件．
 * @returns 取得条件の JSON を UTF-8 で符号化した，パディングなしの base64url 文字列．
 */
const serializeCursor = (payload: PlaylistCursorPayload): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')

/**
 * 次ページの取得条件を検証し，一覧の続きを示すカーソルを生成する．
 *
 * @param payload - Tool 名，使用中のチャンネル ID，ページサイズ，YouTube のページトークンを含む取得条件．
 * 収録項目一覧では正規化済みの再生リスト ID も含める．
 * @returns ページ応答の `nextCursor` としてクライアントに渡す文字列．
 * @throws 取得条件がスキーマに一致しない場合は `ZodError`．
 */
export const encodePlaylistCursor = (payload: PlaylistCursorPayload): string =>
  serializeCursor(playlistCursorSchema.parse(payload))

/**
 * 前ページのカーソルを検証し，次ページの取得条件を復元する．
 * 復元した Tool 名とチャンネル ID は，次ページの要求を組み立てる際に今回の Tool と使用中のチャンネルに照合する．
 *
 * @param cursor - 続きの要求でクライアントが `cursor` に指定した文字列．前の応答の `nextCursor` を受け取る．
 * @returns スキーマに適合し，符号化し直した文字列が入力と一致した場合は，復元した取得条件．それ以外は `null`．
 */
export const decodePlaylistCursor = (cursor: string): PlaylistCursorPayload | null => {
  if (cursor.length === 0 || /[^A-Za-z0-9_-]/.test(cursor)) {
    return null
  }

  let value: unknown
  try {
    value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  const result = playlistCursorSchema.safeParse(value)
  if (!result.success || serializeCursor(result.data) !== cursor) {
    return null
  }
  return result.data
}
