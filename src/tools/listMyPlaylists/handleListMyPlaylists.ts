import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { type Result, success } from '#src/result/index'
import { buildMyPlaylistsPage } from '#src/tools/playlistPagination/buildPlaylistPages'
import { resolveMyPlaylistsPageRequest } from '#src/tools/playlistPagination/resolvePlaylistPageRequest'
import { fetchMyPlaylistsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'

import type { ListMyPlaylistsInput } from './schema/inputSchema.ts'
import type { ListMyPlaylistsPage } from './schema/structuredContentSchema.ts'

/**
 * 選択中のチャンネルが所有する再生リストを 1 ページ取得する．
 *
 * @param input - 検証済みの入力．初回は任意の pageSize，続きは前のページの nextCursor を cursor に指定する．
 * @param getActiveChannelClient - 要求ごとに，使用中のチャンネル ID，専用の YouTube クライアント，
 * 応答直前に選択を照合する関数を返す認可取得関数．
 * @param signal - この一覧要求の中止を知らせるシグナル．
 * @returns 成功時は再生リストの配列と nextCursor を含むページ．最終ページの nextCursor は null．
 * 認可取得・カーソル検証・一覧取得・選択の再照合が失敗した場合は，その失敗結果を返す．
 * @throws 要求が中止された場合はその中止理由で，想定外の例外が発生した場合はその例外で Promise が拒否される．
 */
export const handleListMyPlaylists = async (
  input: ListMyPlaylistsInput,
  getActiveChannelClient: GetActiveChannelClient,
  signal: AbortSignal,
): Promise<Result<ListMyPlaylistsPage>> => {
  signal.throwIfAborted()
  const active = await getActiveChannelClient(signal)
  signal.throwIfAborted()
  if (!active.ok) {
    return active
  }

  const { channelId, youtubeClient, confirmStillActive } = active.data
  const request = resolveMyPlaylistsPageRequest(input, channelId)
  if (!request.ok) {
    return request
  }

  const page = await fetchMyPlaylistsPage(request.data, youtubeClient, signal)
  signal.throwIfAborted()
  if (!page.ok) {
    return page
  }

  const confirmed = await confirmStillActive()
  signal.throwIfAborted()
  if (!confirmed.ok) {
    return confirmed
  }
  return success(buildMyPlaylistsPage(page.data, request.data, channelId))
}
