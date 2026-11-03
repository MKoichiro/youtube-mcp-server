import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

/**
 * 入力と API 応答の動画 ID に適用する正規表現．
 *
 * @remarks
 * ASCII 英数字，ハイフン，アンダースコアからなる 11 文字を受け付ける．
 * 動画の実在・公開状態は確認しない．
 *
 * @see {@link https://developers.google.com/google-ads/api/docs/account-management/linking-youtube | 動画 ID の長さの根拠}
 * @see {@link https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_video.py | 許容文字の参考実装（YouTube の公式仕様ではない）}
 */
export const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/

// ホスト名と video ID の取得方法の対応表．
const URL_FORMAT_BY_HOST: ReadonlyMap<string, 'youtube' | 'watch' | 'shortened' | 'embed'> =
  new Map([
    ['youtube.com', 'youtube'],
    ['www.youtube.com', 'youtube'],
    ['m.youtube.com', 'youtube'],
    ['music.youtube.com', 'watch'],
    ['youtu.be', 'shortened'],
    ['www.youtu.be', 'shortened'],
    ['youtube-nocookie.com', 'embed'],
    ['www.youtube-nocookie.com', 'embed'],
  ])

/**
 * YouTube 動画 URL または動画 ID を検証し，動画 ID を返す．
 *
 * @remarks
 * 次の入力形式に対応する．
 *
 * - 動画 ID：ASCII 英数字，`_`，`-` からなる 11 文字．
 * - youtube.com・www.youtube.com・m.youtube.com：watch・Shorts・live・embed・v URL．
 * - music.youtube.com：watch URL．
 * - youtu.be・www.youtu.be：短縮 URL．
 * - youtube-nocookie.com・www.youtube-nocookie.com：embed URL．
 *
 * URL は HTTP または HTTPS に限る．
 * watch URL は /watch の v パラメーター，短縮 URL はパスから ID を取り出す．
 * その他は /shorts/ID・/live/ID・/embed/ID・/v/ID の形に完全一致する場合だけ取り出す．
 * /embed/videoseries と /embed/live_stream は単一動画を指定しないため受け付けない．
 * 動画 ID の取得に不要なクエリやフラグメントは無視する．
 * パスから得た ID 候補への独自の URL デコードや，入力への trim は行わない．
 *
 * 形式の不備は，URL・プロトコル・ホスト・パス・ID の分類に応じた失敗の Result で返す．
 * 通信とログ出力は行わず，動画の実在・公開状態は確認しない．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @returns 成功時は data に動画 ID，失敗時は error に AppError を持つ Result．
 *
 * @example
 * ```ts
 * normalizeVideoId('https://youtu.be/dQw4w9WgXcQ?t=90')
 * // => { ok: true, data: 'dQw4w9WgXcQ' }
 * ```
 */
export const normalizeVideoId = (video: string): Result<string> => {
  if (VIDEO_ID_REGEX.test(video)) {
    return success(video)
  }

  const url = URL.parse(video)
  if (url === null) {
    return failure(EN.INPUT_INVALID_VIDEO)
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return failure(EN.INPUT_UNSUPPORTED_PROTOCOL)
  }

  const urlFormat = URL_FORMAT_BY_HOST.get(url.hostname)
  if (urlFormat === undefined) {
    return failure(EN.INPUT_UNSUPPORTED_HOST)
  }

  const videoId = ((): string | null => {
    switch (urlFormat) {
      case 'watch':
        return url.pathname === '/watch' ? url.searchParams.get('v') : null
      case 'shortened':
        return url.pathname.slice(1)
      case 'youtube':
      case 'embed': {
        if (urlFormat === 'youtube' && url.pathname === '/watch') {
          return url.searchParams.get('v')
        }

        // 単一動画の ID ではなく，プレイリストやチャンネルを指定する埋め込み形式．
        if (url.pathname === '/embed/videoseries' || url.pathname === '/embed/live_stream') {
          return null
        }

        const pattern =
          urlFormat === 'youtube' ? /^\/(?:shorts|live|embed|v)\/([^/]+)$/ : /^\/embed\/([^/]+)$/

        return url.pathname.match(pattern)?.[1] ?? null
      }
    }
  })()

  if (videoId === null) {
    return failure(EN.INPUT_UNSUPPORTED_URL)
  }
  if (!VIDEO_ID_REGEX.test(videoId)) {
    return failure(EN.INPUT_INVALID_VIDEO_ID)
  }

  return success(videoId)
}
