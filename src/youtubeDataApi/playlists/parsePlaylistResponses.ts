import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { formatValidationIssues } from '#src/formatValidationIssues'
import { PLAYLIST_ID_REGEX } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * YouTube が返す続きのトークン．省略または null は最終ページを表す．
 *
 * @example `"page-2"`
 */
const nextPageTokenSchema = z.string().min(1).nullish()

/**
 * playlists.list の応答を，取得順のリストと次のページトークンに変換する．
 *
 * @example
 * ```json
 * {"items":[{"id":"PL123","snippet":{"title":"演習"},"contentDetails":{"itemCount":0}}]}
 * ```
 */
const myPlaylistsResponseSchema = z
  .object({
    items: z.array(
      z.object({
        id: z.string().regex(PLAYLIST_ID_REGEX).nullish(),
        snippet: z.object({ title: z.string().nullish() }).nullish(),
        contentDetails: z.object({ itemCount: z.int().nonnegative().nullish() }).nullish(),
      }),
    ),
    nextPageToken: nextPageTokenSchema,
  })
  .transform(({ items, nextPageToken }) => ({
    playlists: items.map(({ id, snippet, contentDetails }) => ({
      playlistId: id ?? null,
      title: snippet?.title ?? null,
      itemCount: contentDetails?.itemCount ?? null,
    })),
    nextPageToken: nextPageToken ?? null,
  }))

/**
 * playlistItems.list の応答を，収録順の動画と次のページトークンに変換する．
 *
 * @example
 * ```json
 * {"items":[{"snippet":{"title":"演習","resourceId":{"videoId":"01234567890"}}},{}],"nextPageToken":"page-2"}
 * ```
 */
const playlistItemsResponseSchema = z
  .object({
    items: z.array(
      z.object({
        snippet: z
          .object({
            title: z.string().nullish(),
            resourceId: z.object({ videoId: z.string().regex(VIDEO_ID_REGEX).nullish() }).nullish(),
          })
          .nullish(),
      }),
    ),
    nextPageToken: nextPageTokenSchema,
  })
  .transform(({ items, nextPageToken }) => ({
    items: items.map(({ snippet }) => ({
      videoId: snippet?.resourceId?.videoId ?? null,
      title: snippet?.title ?? null,
    })),
    nextPageToken: nextPageToken ?? null,
  }))

/**
 * playlists.list の成功応答を検証・変換した 1 ページ．
 *
 * @useDeclaredType
 */
export type MyPlaylistsApiPage = z.output<typeof myPlaylistsResponseSchema>

/**
 * playlistItems.list の成功応答を検証・変換した 1 ページ．
 *
 * @useDeclaredType
 */
export type PlaylistItemsApiPage = z.output<typeof playlistItemsResponseSchema>

/**
 * 一覧の応答を検証し，不正な値の位置を応答形式エラーに記録する．
 *
 * @typeParam Page - スキーマで変換した後の 1 ページの型．
 * @param schema - 今回の一覧 API に対応する応答スキーマ．
 * @param data - JSON として読み取った API 応答．
 * @returns 変換済みのページ，または検証エラーの位置と説明を持つ 3006 の失敗結果．
 * @throws 入力オブジェクトの getter などが投げた例外をそのまま伝える．
 */
const parsePlaylistPage = <Page>(schema: z.ZodType<Page>, data: unknown): Result<Page> => {
  const parsed = schema.safeParse(data)
  if (!parsed.success) {
    return failure(EN.YOUTUBE_RESPONSE_INVALID, {
      params: { details: formatValidationIssues(parsed.error) },
    })
  }
  return success(parsed.data)
}

/**
 * 自分の再生リスト一覧を 1 ページ読み取る．
 *
 * @param data - playlists.list が返した，構造未検証の JSON 本体．
 * @returns リスト ID・タイトル・本数と次のページトークンを含む成功結果，または応答形式エラー．
 * @throws 入力オブジェクトの getter などが投げた例外をそのまま伝える．
 */
export const parseMyPlaylistsResponse = (data: unknown) =>
  parsePlaylistPage(myPlaylistsResponseSchema, data)

/**
 * 指定リストの収録項目を，順序と重複を保って 1 ページ読み取る．
 *
 * @param data - playlistItems.list が返した，構造未検証の JSON 本体．
 * @returns 動画 ID・タイトルと次のページトークンを含む成功結果，または応答形式エラー．
 * @throws 入力オブジェクトの getter などが投げた例外をそのまま伝える．
 */
export const parsePlaylistItemsResponse = (data: unknown) =>
  parsePlaylistPage(playlistItemsResponseSchema, data)
