import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'

import { YC } from './constants.ts'

// ホスト名と video ID の取得方法の対応表．
const URL_FORMAT_BY_HOST: ReadonlyMap<string, 'watch' | 'shortened'> = new Map([
  ['youtube.com', 'watch'],
  ['www.youtube.com', 'watch'],
  ['youtu.be', 'shortened'],
  ['www.youtu.be', 'shortened'],
])

/**
 * YouTube 動画 URL または動画 ID を検証し，動画 ID を返す．
 *
 * @remarks
 * 次の入力形式に対応する．
 *
 * - 動画 ID：ASCII 英数字，`_`，`-` からなる 11 文字．
 * - 通常 URL：`https://youtube.com/watch?v=...`（`www.youtube.com` も可）．
 * - 短縮 URL：`https://youtu.be/...`（`www.youtu.be` も可）．
 *
 * URL は HTTP または HTTPS に限り，通常 URL はパスが `/watch` の場合だけ受け付ける．
 * 通常 URL の `v` または短縮 URL のパスから ID を取り出し，形式を再検証する．
 * 動画 ID の取得に不要なクエリやフラグメントは無視する．
 * Shorts URL や `/embed/` の URL には対応しない．
 *
 * 形式の不備は，URL・プロトコル・ホスト・パス・ID の分類に応じた失敗の `Result` で返す．
 * 通信とログ出力は行わず，動画の実在・公開状態は確認しない．
 *
 * @param video - 対応する YouTube 動画 URL または動画 ID．
 * @returns 成功時は `data` に動画 ID，失敗時は `error` に `AppError` を持つ `Result`．
 *
 * @example
 * ```ts
 * normalizeVideoId('https://youtu.be/dQw4w9WgXcQ?t=90')
 * // => { ok: true, data: 'dQw4w9WgXcQ' }
 * ```
 */
export const normalizeVideoId = (video: string): Result<string> => {
  if (YC.VIDEO_ID_REGEX.test(video)) {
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
    }
  })()

  if (videoId === null) {
    return failure(EN.INPUT_UNSUPPORTED_URL)
  }
  if (!YC.VIDEO_ID_REGEX.test(videoId)) {
    return failure(EN.INPUT_INVALID_VIDEO_ID)
  }

  return success(videoId)
}
