import type { z } from 'zod'
import type { thumbnailSchema, youtubeVideoItemSchema } from './schemas.ts'

/**
 * `parseVideoInfo` が YouTube API の応答から検証・変換して返す動画情報の形．
 *
 * @remarks
 * {@link youtubeVideoItemSchema} の変換後の出力型を使い，検証・変換と型定義を一致させる．
 * 全フィールドを必ず持ち，取得できない任意項目は原則として `null` にする．
 * サムネイル候補がない場合は空配列となり，`thumbnails` 自体は `null` を含まない．
 * `publishedDate` は内部では `Date` とし，MCP 応答の生成時に ISO 8601 文字列へ変換する．
 * 解析時にタイトル・説明文を短縮したり，サムネイル候補を選別したりしない．
 */
export type VideoInfo = z.output<typeof youtubeVideoItemSchema>

/**
 * 検証・変換済みのサムネイル 1 件の URL と寸法．全フィールドを必ず持つ．
 *
 * @remarks
 * {@link thumbnailSchema} の変換後の出力型を使い，欠損した寸法を `null` にそろえた形を表す．
 * URL は空でない文字列とし，構文や到達可能性までは検証しない．
 * 幅と高さは非負の安全な整数，または未提供を表す `null` になる．
 */
export type Thumbnail = z.output<typeof thumbnailSchema>
