/**
 * `parseVideoInfo` が YouTube API の応答から検証・変換して返す動画情報の形．
 *
 * @remarks
 * 全フィールドを必ず持ち，取得できない任意項目は原則として `null` にする．
 * サムネイル候補がない場合，`parseVideoInfo` は空配列を返す．
 * `publishedDate` は内部では `Date` とし，MCP 応答の生成時に ISO 8601 文字列へ変換する．
 * 解析時にタイトル・説明文を短縮したり，サムネイル候補を選別したりしない．
 */
export type VideoInfo = {
  /** 検証済みの 11 文字の動画 ID． */
  videoId: string
  /** 動画タイトル．取得できない場合は `null`． */
  title: null | string
  /** 投稿元チャンネルの ID．取得できない場合は `null`． */
  channelId: null | string
  /** 投稿元チャンネルの表示名．取得できない場合は `null`． */
  channelTitle: null | string
  /** 短縮していない説明文．取得できない場合は `null`． */
  description: null | string
  /** 公開日時を表す有効な `Date`．取得できない場合は `null`． */
  publishedDate: null | Date
  /** 動画時間の総秒数を表す非負の安全な整数．取得できない場合は `null`． */
  durationSeconds: null | number
  /**
   * サムネイル候補の一覧．型として `null` も許容するが，
   * `parseVideoInfo` は候補がない場合に空配列を返す．
   */
  thumbnails: null | Thumbnail[]
  /** 動画 ID から組み立てた `https://www.youtube.com/watch?v=...` 形式の URL． */
  normalizedVideoUrl: string
}

/** `parseThumbnails` が返すサムネイル 1 件の URL と寸法．全フィールドを必ず持つ． */
export type Thumbnail = {
  /** 空でない URL 文字列．`parseThumbnails` では URL の構文や到達可能性までは検証しない． */
  url: string
  /** 幅（ピクセル）を表す非負の安全な整数．取得できない場合は `null`． */
  width: null | number
  /** 高さ（ピクセル）を表す非負の安全な整数．取得できない場合は `null`． */
  height: null | number
}
