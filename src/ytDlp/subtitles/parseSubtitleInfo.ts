import { z } from 'zod'

import { ERROR_NAMES as EN } from '#src/errors/index'
import type { Result } from '#src/result/index'
import { failure, success } from '#src/result/index'
import { VIDEO_ID_REGEX } from '#src/videoId'

/**
 * HTTP headers shared by the video or attached to one format. Omission and explicit null are preserved.
 *
 * @example
 * ```json
 * {"Accept-Language": "en"}
 * ```
 */
const httpHeadersSchema = z.record(z.string(), z.string()).nullish()

/**
 * Keys are source subtitle tags. Each may offer multiple formats, such as vtt and srt.
 *
 * @example
 * ```json
 * {"en": [{"ext": "vtt", "url": "https://example.com/captions.vtt"}]}
 * ```
 */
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
 * Structure of a decoded yt-dlp subtitle metadata document.
 *
 * @remarks
 * Validate the value obtained by parsing the command's JSON stdout.
 * This example shows two formats of one uploader track with illustrative URLs.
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
 * Validated fields used to assess stream status and select subtitles.
 *
 * @useDeclaredType
 */
export type SubtitleInfo = z.infer<typeof subtitleInfoSchema>

/**
 * Reads subtitle selection metadata from yt-dlp's JSON output for one video.
 *
 * @param stdout - Standard output from a successful list command.
 * @param expectedVideoId - Normalized video ID supplied in the subtitle request.
 * @returns Stream status and per-tag format lists, distinguishing omitted lists from empty ones.
 * Invalid JSON, an invalid schema, or a mismatched video ID yields TRANSCRIPT_LIST_INVALID.
 * @throws Propagates unexpected parsing exceptions.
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
