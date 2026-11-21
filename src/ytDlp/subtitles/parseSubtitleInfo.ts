import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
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
 * 検証済みの字幕一覧から，配信状態の判定と字幕選択に使う項目．
 *
 * @useDeclaredType
 */
export type SubtitleInfo = z.infer<typeof subtitleInfoSchema>

/**
 * yt-dlp が動画 1 本について出力した JSON から，字幕選択に使う項目を読み取る．
 *
 * @param stdout - 一覧取得コマンドが正常終了したときの標準出力．
 * @param expectedVideoId - 今回の字幕要求で指定した，正規化済みの動画 ID．
 * @returns 成功時は配信状態と字幕タグごとの形式一覧を返し，省略された一覧と空の一覧を区別する．
 * JSON の構文不正，項目の形式不正，要求した動画 ID との不一致は TRANSCRIPT_LIST_INVALID を返す．
 * @throws 解析中に生じた想定外の例外をそのまま伝える．
 */
export const parseSubtitleInfo = (
  stdout: string,
  expectedVideoId: string,
): Result<SubtitleInfo> => {
  let data: unknown
  try {
    data = JSON.parse(stdout)
  } catch (cause) {
    if (cause instanceof SyntaxError) {
      return failure(EN.TRANSCRIPT_LIST_INVALID, { cause })
    }
    throw cause
  }

  const info = subtitleInfoSchema.safeParse(data)
  if (!info.success) {
    return failure(EN.TRANSCRIPT_LIST_INVALID, { cause: info.error })
  }
  if (info.data.id !== expectedVideoId) {
    return failure(EN.TRANSCRIPT_LIST_INVALID)
  }
  return success(info.data)
}
