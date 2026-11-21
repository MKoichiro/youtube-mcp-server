import { z } from 'zod'

/** 初回は video，続きは cursor だけを持つ，検証済みの入力． */
export type GetVideoTranscriptInput =
  | { readonly video: string; readonly cursor?: never }
  | { readonly video?: never; readonly cursor: string }

/**
 * `get-video-transcript` の入力．初回と続きのどちらか一方を指定する．
 *
 * @remarks
 * refine は実行時に排他条件を検証し，minProperties と maxProperties は同じ条件を MCP クライアントへ公開する．
 * 空文字も文字列として受け付け，動画の形式は normalizeVideoId，カーソルの内容は readNextTranscriptPage が検証する．
 */
export const getVideoTranscriptInputSchema = z
  .strictObject({
    video: z
      .string()
      .describe('A YouTube video ID or supported video URL for the first page.')
      .exactOptional(),
    cursor: z
      .string()
      .describe('The nextCursor from the previous page, passed unchanged.')
      .exactOptional(),
  })
  .refine((input): input is GetVideoTranscriptInput => Object.keys(input).length === 1, {
    error: 'Provide exactly one of video or cursor.',
  })
  .meta({ minProperties: 1, maxProperties: 1 })
