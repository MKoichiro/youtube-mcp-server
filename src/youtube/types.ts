import type { z } from 'zod'

import type { videoInfoSchema } from './videoInfoSchema.ts'

/**
 * parseVideosResponse が YouTube API の応答から検証・変換して返す動画情報の形．
 *
 * @remarks
 * {@link videoInfoSchema} から型を導出し，API 応答の変換関数の戻り値をこの型で確認する．
 * 全フィールドを必ず持ち，取得できない任意項目は原則として null にする．
 * サムネイル候補がない場合は空配列となり，thumbnails 自体は null を含まない．
 * publishedAt は UTC の ISO 8601 文字列とし，取得できない場合は null にする．
 * 解析時にタイトル・説明文を短縮したり，サムネイル候補を選別したりしない．
 */
export type VideoInfo = z.output<typeof videoInfoSchema>

/**
 * 検証・変換済みのサムネイル 1 件の URL と寸法．全フィールドを必ず持つ．
 *
 * @remarks
 * VideoInfo の thumbnails 配列の要素型を使い，欠損した寸法を `null` にそろえた形を表す．
 * URL は空でない文字列とし，構文や到達可能性までは検証しない．
 * 幅と高さは非負の安全な整数，または未提供を表す `null` になる．
 */
export type Thumbnail = VideoInfo['thumbnails'][number]

/** 一回の動画取得で必要な，正規化済み ID と API の取得条件． */
export type VideosRequest = {
  /** 1 件以上の正規化・重複除去済み動画 ID．入力ごとの対応は Tool 側で別に保持する． */
  readonly videoIds: readonly string[]
  /** タイトル・説明文の希望言語．省略時は動画の既定言語を取得する． */
  readonly language?: string
  /** 取得対象の入力が一つでも説明文を必要とする場合に true．文字数制限は取得後に適用する． */
  readonly includeDescription: boolean
  /** 取得対象の入力が一つでもタグを必要とする場合に true． */
  readonly includeTags: boolean
}
