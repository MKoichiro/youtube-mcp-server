// TODO: あとで正規化
// normalizeVideoId() の返り値の型定義．
type normalizeVideoIdResult = { ok: true; videoId: string } | { ok: false; message: string }

/**
 * YouTube 動画 URL または動画 ID を検証し，動画 ID の正規化結果を返す．
 *
 * @remarks
 * 次の入力形式に対応する．
 *
 * - 動画 ID：半角英数字，`_`，`-` からなる 11 文字．
 * - 通常 URL：`youtube.com/watch?v=...`（`www.youtube.com` を含む）．
 * - 短縮 URL：`youtu.be/...`（`www.youtu.be` を含む）．
 *
 * URL のプロトコルは HTTP または HTTPS に限る．
 * 再生開始時刻など，動画 ID の取得に不要なクエリやフラグメントは無視する．
 * Shorts URL や embed URL には対応しない．
 *
 * 外部通信は行わず，動画の存在や公開状態は確認しない．
 * 入力形式が不正な場合は，例外を投げずに失敗結果を返す．
 * 呼び出し側で，失敗結果の `message` をログ出力する対応を期待する．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @returns 成功時は `{ ok: true, videoId }`，失敗時は `{ ok: false, message }`．
 *
 * @example
 * ```ts
 * normalizeVideoId('https://youtu.be/dQw4w9WgXcQ?t=90')
 * // => { ok: true, videoId: 'dQw4w9WgXcQ' }
 * ```
 */
export const normalizeVideoId = (video: string): normalizeVideoIdResult => {
  const success = (videoId: string): normalizeVideoIdResult => ({ ok: true, videoId })
  const failure = (message: string): normalizeVideoIdResult => ({ ok: false, message })

  // 長さ（11 文字）の根拠：
  // https://developers.google.com/google-ads/api/docs/account-management/linking-youtube
  // 許容文字の参考実装（YouTube の公式仕様ではない）：
  // https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/youtube/_video.py
  const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/

  // ホスト名と video ID の取得方法の対応表．
  const URL_FORMAT_BY_HOST = new Map<string, 'watch' | 'shortened'>([
    ['youtube.com', 'watch'],
    ['www.youtube.com', 'watch'],
    ['youtu.be', 'shortened'],
    ['www.youtu.be', 'shortened'],
  ])

  if (VIDEO_ID_REGEX.test(video)) {
    return success(video)
  }

  const url = URL.parse(video)
  if (url === null) {
    return failure(
      `Input error: Expected a YouTube video URL or an 11-character video ID. (function: ${normalizeVideoId.name} code: XXX)`,
    )
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return failure(
      `Input error: The URL must use HTTP or HTTPS. (function: ${normalizeVideoId.name} code: XXX)`,
    )
  }

  const urlFormat = URL_FORMAT_BY_HOST.get(url.hostname)
  if (urlFormat === undefined) {
    return failure(
      `Input error: The URL must use a supported YouTube domain. (function: ${normalizeVideoId.name} code: XXX)`,
    )
  }

  const videoId = ((): string | null => {
    switch (urlFormat) {
      case 'watch':
        return url.pathname === '/watch' ? url.searchParams.get('v') : null
      case 'shortened':
        return url.pathname.slice(1)
    }
  })()

  if (videoId === null) {
    return failure(
      `Input error: Expected a watch URL with a v parameter or a youtu.be URL. (function: ${normalizeVideoId.name} code: XXX)`,
    )
  }
  if (!VIDEO_ID_REGEX.test(videoId)) {
    return failure(
      `Input error: The video ID must contain exactly 11 letters, digits, "-" or "_". (function: ${normalizeVideoId.name} code: XXX)`,
    )
  }

  return success(videoId)
}
