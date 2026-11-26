import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, type Result, success } from '#src/result/index'

/**
 * 生の再生リスト ID と，URL から取り出した list 値に適用する入力規則．
 *
 * @remarks
 * YouTube Data API は再生リスト ID を文字列と定義し，許容文字を列挙していない．
 * NewPipeExtractor と yt-dlp の再生リスト ID 認識を参考に，ASCII 英数字・ハイフン・アンダースコアを受け付ける．
 * 長さや接頭辞は固定しない．リストの存在と閲覧可否は一覧取得時に YouTube が判定する．
 * YouTube が返した ID をこの規則で拒否する例が見つかった場合は，許容文字を見直す．
 *
 * @see {@link https://developers.google.com/youtube/data/reference/rest/v3/playlists#id | 再生リスト ID の公式定義}
 * @see {@link https://github.com/TeamNewPipe/NewPipeExtractor/blob/dev/extractor/src/main/java/org/schabi/newpipe/extractor/services/youtube/linkHandler/YoutubePlaylistLinkHandlerFactory.java#L43-L51 | URL の list 値に対する文字種の検査例}
 * @see {@link https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_base.py#L483 | 再生リスト ID の文字種と接頭辞の認識例}
 */
export const PLAYLIST_ID_REGEX = /^[A-Za-z0-9_-]+$/

/**
 * 再生リスト ID または YouTube の再生リストページ URL から ID を取り出す．
 *
 * @remarks
 * URL は HTTPS の www.youtube.com の /playlist を対象とする．
 * list パラメーターは 1 個だけ受け付け，ほかのクエリとフラグメントは無視する．
 * URLSearchParams が復号した値を生の ID と同じ規則で検証する．
 * この関数は通信を行わず，リストの存在と閲覧権限は一覧取得時に YouTube が判定する．
 *
 * @param playlist - 再生リスト ID または再生リストページの URL．
 * @returns 成功時は再生リスト ID，入力の形式が不正ならエラー 2007 の失敗結果．
 *
 * @example
 * ```ts
 * normalizePlaylistId('https://www.youtube.com/playlist?list=PL123_456-789&si=share')
 * // => { ok: true, data: 'PL123_456-789' }
 * ```
 */
export const normalizePlaylistId = (playlist: string): Result<string> => {
  if (PLAYLIST_ID_REGEX.test(playlist)) {
    return success(playlist)
  }

  // URL.parse が補正するスラッシュの欠落，空白，バックスラッシュも入力エラーとする．
  if (!/^https:\/\//i.test(playlist) || /[\s\\]/u.test(playlist)) {
    return failure(EN.INPUT_INVALID_PLAYLIST)
  }

  const url = URL.parse(playlist)
  if (
    url?.origin !== 'https://www.youtube.com' ||
    url.pathname !== '/playlist' ||
    url.username !== '' ||
    url.password !== ''
  ) {
    return failure(EN.INPUT_INVALID_PLAYLIST)
  }

  const ids = url.searchParams.getAll('list')
  const [id] = ids
  if (ids.length !== 1 || id === undefined || !PLAYLIST_ID_REGEX.test(id)) {
    return failure(EN.INPUT_INVALID_PLAYLIST)
  }

  return success(id)
}
