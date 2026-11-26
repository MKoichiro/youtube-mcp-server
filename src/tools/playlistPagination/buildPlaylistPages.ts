import type { ListMyPlaylistsPage } from '#src/tools/listMyPlaylists/schema/structuredContentSchema'
import type { ListPlaylistItemsPage } from '#src/tools/listPlaylistItems/schema/structuredContentSchema'
import type {
  PlaylistItemsPageRequest,
  PlaylistPageRequest,
} from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import type {
  MyPlaylistsApiPage,
  PlaylistItemsApiPage,
} from '#src/youtubeDataApi/playlists/parsePlaylistResponses'

import { encodePlaylistCursor } from './playlistCursorCodec.ts'

/**
 * 取得した再生リストの一覧を，list-my-playlists が返す公開ページにする．
 *
 * @param page - playlists.list の成功応答から取り出したリストと次のページトークン．
 * @param request - このページの取得条件．次のカーソルには元のページサイズを引き継ぐ．
 * @param activeChannelId - このページを取得した OAuth クライアントのチャンネル ID．
 * @returns 取得順のリストと次のカーソル．次のページトークンが null なら nextCursor は null．
 * @throws 続きがあり，カーソルに含める値がスキーマに適合しない場合は ZodError．
 */
export const buildMyPlaylistsPage = (
  page: MyPlaylistsApiPage,
  request: PlaylistPageRequest,
  activeChannelId: string,
): ListMyPlaylistsPage => ({
  playlists: page.playlists,
  nextCursor:
    page.nextPageToken === null
      ? null
      : encodePlaylistCursor({
          version: 1,
          tool: 'list-my-playlists',
          channelId: activeChannelId,
          pageSize: request.pageSize,
          pageToken: page.nextPageToken,
        }),
})

/**
 * 取得した収録項目を，list-playlist-items が返す公開ページにする．
 *
 * @param page - playlistItems.list の成功応答から取り出した収録順の項目と次のページトークン．
 * @param request - このページの取得に使った正規化済みリスト ID とページサイズを含む条件．
 * @param activeChannelId - このページを取得した OAuth クライアントのチャンネル ID．
 * @returns 対象リストの ID，収録順の項目，次のカーソル．最終ページでもリストの ID を返す．
 * 次のページトークンが null なら nextCursor は null．
 * @throws 続きがあり，カーソルに含める値がスキーマに適合しない場合は ZodError．
 */
export const buildPlaylistItemsPage = (
  page: PlaylistItemsApiPage,
  request: PlaylistItemsPageRequest,
  activeChannelId: string,
): ListPlaylistItemsPage => ({
  playlistId: request.playlistId,
  items: page.items,
  nextCursor:
    page.nextPageToken === null
      ? null
      : encodePlaylistCursor({
          version: 1,
          tool: 'list-playlist-items',
          channelId: activeChannelId,
          playlistId: request.playlistId,
          pageSize: request.pageSize,
          pageToken: page.nextPageToken,
        }),
})
