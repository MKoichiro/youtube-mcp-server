import type { youtube_v3 } from '@googleapis/youtube'

import { requestYoutubeApi } from '#src/youtubeDataApi/requestYoutubeApi'

import {
  createMyPlaylistsListParams,
  createPlaylistItemsListParams,
} from './createPlaylistListParams.ts'
import { parseMyPlaylistsResponse, parsePlaylistItemsResponse } from './parsePlaylistResponses.ts'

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
 * 使用中のチャンネルが所有する再生リストを，playlists.list で 1 ページ取得する．
 *
 * @param request - 初回はページサイズ，続きは同じサイズと復元済みのページトークン．
 * @param youtubeClient - 今回の要求で選択中のチャンネルの認可を設定した YouTube クライアント．
 * @param signal - 一覧要求の中止を知らせるシグナル．
 * @returns 成功時はリストの配列と次のページトークン（最終ページは null）を持つ結果．
 * 取得が失敗した場合はその失敗結果，応答の構造が不正な場合は 3006 の失敗結果．
 * @throws 要求が中止された場合，signal.reason で Promise が拒否される．
 */
export const fetchMyPlaylistsPage = async (
  request: PlaylistPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
) => {
  const params = createMyPlaylistsListParams(request.pageSize, request.pageToken)
  const response = await requestYoutubeApi(
    (options) => youtubeClient.playlists.list(params, { ...options, redirect: 'error' }),
    signal,
    { method: 'playlists.list', hasPageToken: params.pageToken !== undefined },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parseMyPlaylistsResponse(response.data)
}

/**
 * 指定した再生リストの収録項目を，playlistItems.list で 1 ページ取得する．
 *
 * @param request - 正規化済みのリスト ID，ページサイズ，続きの場合は復元済みのページトークン．
 * @param youtubeClient - 今回の要求で選択中のチャンネルの認可を設定した YouTube クライアント．
 * @param signal - 一覧要求の中止を知らせるシグナル．
 * @returns 成功時は収録順の項目と次のページトークン（最終ページは null）を持つ結果．
 * 閲覧できた空のリストは空配列で成功する．取得の失敗はそのまま返し，応答の構造が不正なら 3006 を返す．
 * @throws 要求が中止された場合，signal.reason で Promise が拒否される．
 */
export const fetchPlaylistItemsPage = async (
  request: PlaylistItemsPageRequest,
  youtubeClient: youtube_v3.Youtube,
  signal: AbortSignal,
) => {
  const params = createPlaylistItemsListParams(
    request.playlistId,
    request.pageSize,
    request.pageToken,
  )
  const response = await requestYoutubeApi(
    (options) => youtubeClient.playlistItems.list(params, { ...options, redirect: 'error' }),
    signal,
    { method: 'playlistItems.list', hasPageToken: params.pageToken !== undefined },
  )
  signal.throwIfAborted()
  if (!response.ok) {
    return response
  }
  return parsePlaylistItemsResponse(response.data)
}
