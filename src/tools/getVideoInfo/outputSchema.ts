import { z } from 'zod'

import { videoInfoSchema } from '#src/youtube/videoInfoSchema'

/**
 * 入力単位の失敗を表す，公開用の番号とメッセージを定義する．
 *
 * @remarks
 * URL／ID の形式不正（2001〜2005）と，動画単位の応答不正（3006）に使う．
 * AppError の code と公開用の message をそのまま持つ．
 * 入力値はメッセージへ埋め込まず，対応する入力は VideoResultItem の input で示す．
 */
const videoResultErrorSchema = z.object({
  /** 公開用のエラー番号． */
  code: z.number().int(),
  /** 公開用のメッセージ．入力の URL や ID を含まない． */
  message: z.string(),
})

/**
 * 一つの入力に対応する結果を定義する．input・result・error の全キーを必須とする．
 *
 * @remarks
 * 成功時は result に動画情報を持ち，error は null とする．
 * 失敗時は result を null とし，二つの場合を error で区別する．
 *
 * - error が null：API は正常に応答したが，その動画が応答に含まれなかった．
 * - error が値を持つ：URL／ID の形式不正，または API が返した動画の項目が不正．
 *
 * result と error が同時に値を持つ組合せを，スキーマと JSON Schema の両方で表現しないため，
 * 二つのオブジェクトのユニオンとして定義する．
 */
export const videoResultItemSchema = z.union([
  z.object({
    /** 正規化前の入力文字列． */
    input: z.string(),
    /** この入力に対応する動画情報． */
    result: videoInfoSchema,
    error: z.null(),
  }),
  z.object({
    /** 正規化前の入力文字列． */
    input: z.string(),
    result: z.null(),
    /** 入力単位の失敗．API 応答に動画が含まれなかった場合は null． */
    error: videoResultErrorSchema.nullable(),
  }),
])

/**
 * `get-video-info` の成功時の出力形式．
 *
 * @remarks
 * 入力の順序・件数・重複を保った配列とする．
 * 全件が取得不可または形式不正でも，同じ規則の配列を返す．
 * 要求全体の失敗では structuredContent を返さないため，このスキーマを適用しない．
 */
export const getVideoInfoOutputSchema = z.array(videoResultItemSchema)

/** MCP の公開出力スキーマから導出する，一つの入力に対応する結果の型． */
export type VideoResultItem = z.output<typeof videoResultItemSchema>
