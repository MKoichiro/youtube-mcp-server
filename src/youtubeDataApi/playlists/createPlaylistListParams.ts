import type { youtube_v3 } from '@googleapis/youtube'

/**
 * 使用中のチャンネルが所有する再生リストを 1 ページ取得するための SDK 引数を作る．
 *
 * @param pageSize - 取得条件で確定した 1 ページの最大件数（1〜50）．
 * @param pageToken - 続きの取得条件から復元した YouTube のページトークン．省略時は先頭ページを要求する．
 * @returns `playlists.list` に渡す引数．各リストの ID・タイトル・収録本数と，続きのトークンを要求する．
 */
export const createMyPlaylistsListParams = (
  pageSize: number,
  pageToken?: string,
): youtube_v3.Params$Resource$Playlists$List => ({
  mine: true,
  part: ['snippet', 'contentDetails'],
  fields: 'nextPageToken,items(id,snippet/title,contentDetails/itemCount)',
  maxResults: pageSize,
  ...(pageToken === undefined ? {} : { pageToken }),
})

/**
 * 指定した再生リストの収録項目を 1 ページ取得するための SDK 引数を作る．
 *
 * @param playlistId - 取得条件で確定した再生リスト ID．初回・続きともに同じリストを指定する．
 * @param pageSize - 取得条件で確定した 1 ページの最大件数（1〜50）．
 * @param pageToken - 続きの取得条件から復元した YouTube のページトークン．省略時は先頭ページを要求する．
 * @returns `playlistItems.list` に渡す引数．各収録項目の動画 ID・タイトルと，続きのトークンを要求する．
 */
export const createPlaylistItemsListParams = (
  playlistId: string,
  pageSize: number,
  pageToken?: string,
): youtube_v3.Params$Resource$Playlistitems$List => ({
  playlistId,
  part: ['snippet'],
  fields: 'nextPageToken,items(snippet(title,resourceId/videoId))',
  maxResults: pageSize,
  ...(pageToken === undefined ? {} : { pageToken }),
})
