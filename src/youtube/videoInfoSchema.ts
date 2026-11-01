import { z } from 'zod'

/**
 * 検証・変換済みの動画情報について，MCP 出力の項目を定義する．
 *
 * @remarks
 * 全キーを必須とし，取得できない値は項目ごとに null または空配列で表す．
 * thumbnails は常に配列とし，この応答に含める候補がない場合は [] とする．
 * API 側の未提供と明示的な空一覧は区別せず，動画に画像が存在しないことまでは表さない．
 * YouTube API の応答の検証，欠損補完，日時・期間・サムネイルの変換は videosResponseSchema と parseVideosResponse が担当する．
 * parseVideosResponse の各動画情報では，publishedAt は UTC の ISO 8601 文字列または null となる．
 * 日時・URL・ID は文字列として検証し，ここでは書式を追加検証しない．
 * サムネイル URL が空でないことの検証は API 応答の解析時に行う．
 * 秒数とサムネイルの寸法は，null または非負の安全な整数として検証する．
 * VideoInfo の型の導出に使い，MCP 出力の検証は SDK が担当する．
 * アプリ側では，解析後にこのスキーマで再検証する処理を追加しない．
 */
export const videoInfoSchema = z.object({
  /** 動画 ID．parseVideosResponse の各動画情報では，検証済みの 11 文字． */
  videoId: z.string(),
  /** 動画タイトル．取得できない場合は null． */
  title: z.string().nullable(),
  /** 投稿元チャンネルの ID．取得できない場合は null． */
  channelId: z.string().nullable(),
  /** 投稿元チャンネルの表示名．取得できない場合は null． */
  channelTitle: z.string().nullable(),
  /** 短縮していない説明文．取得できない場合は null． */
  description: z.string().nullable(),
  /** 公開日時を表す UTC の ISO 8601 文字列．取得できない場合は null． */
  publishedAt: z.string().nullable().describe('Publication date and time in UTC ISO 8601 format.'),
  /** 動画時間の総秒数を表す非負の安全な整数．取得できない場合は null． */
  durationSeconds: z.number().int().nonnegative().nullable().describe('Duration in seconds.'),
  /** この応答に含めるサムネイル候補の一覧．候補がない場合は空配列． */
  thumbnails: z.array(
    z.object({
      /** サムネイルの URL 文字列． */
      url: z.string(),
      /** 幅（ピクセル）を表す非負の安全な整数．取得できない場合は null． */
      width: z.number().int().nonnegative().nullable(),
      /** 高さ（ピクセル）を表す非負の安全な整数．取得できない場合は null． */
      height: z.number().int().nonnegative().nullable(),
    }),
  ),
  /** 動画 ID から組み立てた https://www.youtube.com/watch?v=... 形式の URL． */
  normalizedVideoUrl: z.string(),
})
