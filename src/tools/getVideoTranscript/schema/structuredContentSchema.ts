import { z } from 'zod'

import type { TranscriptPage } from '#src/tools/getVideoTranscript/transcriptPage'

const seconds = z.number().nonnegative().describe('Seconds from the start of the video.')
const partial = z.literal(true).describe('Present on every fragment of a split segment.')

/** 異常なく変換できた，分割前の字幕区間． */
const segmentSchema = z.strictObject({
  startSeconds: seconds,
  endSeconds: seconds,
  text: z.string(),
})

/** 変換中に異常が見つかった区間．読めた値は残し，読み取りの失敗や時刻の逆転を error.message で説明する． */
const segmentWithErrorSchema = z.strictObject({
  startSeconds: seconds.nullable(),
  endSeconds: seconds.nullable(),
  text: z.string().nullable(),
  error: z.strictObject({ message: z.string() }),
})

/** 字幕の成功応答 1 ページ．途中のページも最終ページも，同じ 5 項目を返す． */
export const getVideoTranscriptOutputSchema = z.strictObject({
  videoId: z.string().describe('The normalized YouTube video ID.'),
  language: z.string().nullable().describe('Subtitle language, or null when unknown.'),
  subtitleType: z
    .enum(['manual', 'automatic'])
    .describe('Uploader-provided or auto-generated subtitles.'),
  segments: z.array(
    z.union([
      segmentSchema,
      segmentWithErrorSchema,
      segmentSchema.extend({ partial }),
      segmentWithErrorSchema.extend({ text: z.string(), partial }),
    ]),
  ),
  nextCursor: z.string().nullable().describe('Cursor for the next page, or null on the last page.'),
}) satisfies z.ZodType<TranscriptPage>
