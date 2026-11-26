import { ERROR_NAMES as EN } from '#src/errors/index'
import { normalizePlaylistId } from '#src/playlistId'
import { failure, type Result, success } from '#src/result/index'
import type { ListMyPlaylistsInput } from '#src/tools/listMyPlaylists/schema/inputSchema'
import type { ListPlaylistItemsInput } from '#src/tools/listPlaylistItems/schema/inputSchema'

import { DEFAULT_PLAYLIST_PAGE_SIZE } from './inputFields.ts'
import { decodePlaylistCursor } from './playlistCursorCodec.ts'

/** 一覧を 1 ページ取得する条件．pageToken は続きのページにだけ含める． */
export interface PlaylistPageRequest {
  readonly pageSize: number
  readonly pageToken?: string
}

/** 収録項目を 1 ページ取得する条件．playlistId は初回・続きともに正規化済みの ID． */
export interface PlaylistItemsPageRequest extends PlaylistPageRequest {
  readonly playlistId: string
}

/**
 * 自分の再生リストを 1 ページ取得する条件を決める．
 *
 * @param input - 入力スキーマで検証済みの引数．初回は任意の `pageSize`，続きは `cursor` のみを受け取る．
 * @param activeChannelId - 今回の要求で使用する認可に対応するチャンネル ID．
 * @returns 初回はページサイズ（省略時は 50 件），続きは元のページサイズとページトークンを含む成功結果．
 * カーソルの形式が不正な場合や，Tool 名またはチャンネル ID が一致しない場合はエラー 2008 の失敗結果．
 */
export const resolveMyPlaylistsPageRequest = (
  input: ListMyPlaylistsInput,
  activeChannelId: string,
): Result<PlaylistPageRequest> => {
  if (input.cursor === undefined) {
    return success({ pageSize: input.pageSize ?? DEFAULT_PLAYLIST_PAGE_SIZE })
  }

  const cursor = decodePlaylistCursor(input.cursor)
  if (cursor?.tool !== 'list-my-playlists' || cursor.channelId !== activeChannelId) {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }
  return success({ pageSize: cursor.pageSize, pageToken: cursor.pageToken })
}

/**
 * 指定した再生リストの収録項目を 1 ページ取得する条件を決める．
 *
 * @param input - 入力スキーマで検証済みの引数．初回は `playlist` と任意の `pageSize`，続きは `cursor` のみを受け取る．
 * @param activeChannelId - 今回の要求で使用する認可に対応するチャンネル ID．
 * @returns 初回は正規化したリスト ID とページサイズ（省略時は 50 件）を含む成功結果．
 * 続きは元のリスト ID・ページサイズ・ページトークンを含む成功結果．
 * 初回の `playlist` が不正なら 2007，カーソルの形式が不正か Tool 名・チャンネル ID のいずれかが一致しなければ 2008 の失敗結果．
 */
export const resolvePlaylistItemsPageRequest = (
  input: ListPlaylistItemsInput,
  activeChannelId: string,
): Result<PlaylistItemsPageRequest> => {
  if (input.cursor === undefined) {
    const playlistId = normalizePlaylistId(input.playlist)
    if (!playlistId.ok) {
      return playlistId
    }
    return success({
      playlistId: playlistId.data,
      pageSize: input.pageSize ?? DEFAULT_PLAYLIST_PAGE_SIZE,
    })
  }

  const cursor = decodePlaylistCursor(input.cursor)
  if (cursor?.tool !== 'list-playlist-items' || cursor.channelId !== activeChannelId) {
    return failure(EN.INPUT_INVALID_PLAYLIST_CURSOR)
  }
  return success({
    playlistId: cursor.playlistId,
    pageSize: cursor.pageSize,
    pageToken: cursor.pageToken,
  })
}
