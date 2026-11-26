import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { type Result, success } from '#src/result/index'
import { buildPlaylistItemsPage } from '#src/tools/playlistPagination/buildPlaylistPages'
import { resolvePlaylistItemsPageRequest } from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

import type { ListPlaylistItemsInput } from './schema/inputSchema.ts'
import type { ListPlaylistItemsPage } from './schema/structuredContentSchema.ts'

/**
 * 選択中のチャンネルの認可で，指定した再生リストの収録項目を 1 ページ取得する．
 *
 * @param input - 検証済みの入力．初回は playlist に再生リスト ID またはリストページの URL を指定する．
 * pageSize の既定値は 50 件．続きは前のページの nextCursor を cursor に指定する．
 * @param getActiveChannelClient - この要求に使うチャンネル ID と YouTube クライアントを取得する関数．
 * 成功時には，応答直前に同じチャンネルが選択されているかを確認する関数も返す．
 * @param signal - この一覧要求の中止を知らせるシグナル．
 * @returns 正規化済みの playlistId，収録順の items，nextCursor を持つページを包んだ成功結果．
 * 空のリストでは items は空配列になり，最終ページでは nextCursor は null になる．
 * 認可取得，リスト ID やカーソルの検証，一覧取得，選択の再照合に失敗した場合は，その失敗結果を返す．
 * @throws 要求が中止された場合はその中止理由で，想定外の例外が発生した場合はその例外で Promise が拒否される．
 */
export const handleListPlaylistItems = async (
  input: ListPlaylistItemsInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListPlaylistItemsPage>> => {
  signal.throwIfAborted()
  const active = await getActiveChannelClient(signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId, youtubeClient, confirmStillActive } = active.data
  const request = resolvePlaylistItemsPageRequest(input, channelId)
  if (!request.ok) {
    return request
  }

  const page = await fetchPlaylistItemsPage(request.data, youtubeClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }
  return success(buildPlaylistItemsPage(page.data, request.data, channelId))
}
