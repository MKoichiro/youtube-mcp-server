import { z } from 'zod'

import { VIDEO_ID_REGEX } from '#src/videoId'

// 動画全体と字幕形式の両方で使う HTTP ヘッダー．未指定と明示的な null を保持する．
const httpHeadersSchema = z.record(z.string(), z.string()).nullish()

// キーは取得元の字幕タグ．同じタグに vtt，srt など複数の形式が入る．
const formatsByTagSchema = z.record(
  z.string().min(1),
  z.array(
    z.object({
      ext: z.string().min(1),
      url: z.string().min(1).nullish(),
      protocol: z.string().nullish(),
      http_headers: httpHeadersSchema,
      impersonate: z.union([z.boolean(), z.string(), z.array(z.string())]).nullish(),
    }),
  ),
)

/**
 * yt-dlp の字幕一覧 JSON を読み取った値の構造．
 *
 * @remarks
 * stdout は JSON 形式の文字列．JSON.parse で得た値をこのスキーマで検証する．
 * 次の例では，同じ投稿者字幕に vtt と srt の 2 形式がある．URL は説明用の架空値．
 *
 * @example
 * ```json
 * {
 *   "id": "dQw4w9WgXcQ",
 *   "live_status": "not_live",
 *   "is_live": false,
 *   "http_headers": { "Accept-Language": "en" },
 *   "subtitles": {
 *     "en": [
 *       { "ext": "vtt", "url": "https://example.com/manual.en.vtt", "impersonate": true },
 *       { "ext": "srt", "url": "https://example.com/manual.en.srt" }
 *     ]
 *   },
 *   "automatic_captions": {
 *     "en-orig": [
 *       { "ext": "vtt", "url": "https://example.com/automatic.en-orig.vtt" }
 *     ]
 *   }
 * }
 * ```
 */
const subtitleInfoSchema = z.object({
  id: z.string().regex(VIDEO_ID_REGEX),
  live_status: z.string().nullish(),
  is_live: z.boolean().nullish(),
  http_headers: httpHeadersSchema,
  subtitles: formatsByTagSchema.optional(),
  automatic_captions: formatsByTagSchema.optional(),
})

/**
 * yt-dlp が動画 1 本について出力した JSON から，字幕選択に使う項目を読み取る．
 *
 * @param stdout - 一覧取得コマンドが正常終了したときの標準出力．
 * @param expectedVideoId - 今回の字幕要求で指定した，正規化済みの動画 ID．
 * @returns 対象動画の配信状態と，字幕タグごとの形式一覧．省略された一覧と空の一覧を区別する．
 * @throws JSON または項目の形式が不正な場合，あるいは動画 ID が要求と異なる場合のエラー．
 */
export const parseSubtitleInfo = (stdout: string, expectedVideoId: string) => {
  const data: unknown = JSON.parse(stdout)
  const info = subtitleInfoSchema.parse(data)
  if (info.id !== expectedVideoId) {
    throw new Error('Unexpected video ID in yt-dlp subtitle information')
  }
  return info
}
