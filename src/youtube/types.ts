/**
 * 検証・変換済みのサムネイル 1 件の URL と寸法．全フィールドを必ず持つ．
 *
 * @remarks
 * 欠損した寸法を `null` にそろえた形を表す．
 * URL は空でない文字列とし，構文や到達可能性までは検証しない．
 * 幅と高さは非負の安全な整数，または未提供を表す `null` になる．
 */
export type Thumbnail = {
  /** サムネイルの URL 文字列． */
  readonly url: string
  /** 幅（ピクセル）．取得できない場合は null． */
  readonly width: number | null
  /** 高さ（ピクセル）．取得できない場合は null． */
  readonly height: number | null
}

/**
 * parseVideosResponse が YouTube API の応答から検証・変換して返す，動画 1 本分の情報．
 *
 * @remarks
 * 全フィールドを必ず持ち，取得できない任意項目は原則として null にする．
 * サムネイル候補やタグがない場合は空配列となり，thumbnails と tags 自体は null を含まない．
 * publishedAt は UTC の ISO 8601 文字列とし，取得できない場合は null にする．
 * 解析時にタイトル・説明文を短縮したり，サムネイル候補を選別したりしない．
 * 同じ動画への複数の入力が同じオブジェクトを参照するため，全プロパティを readonly とする．
 */
export type VideoMetadata = {
  /** 検証済みの 11 文字の動画 ID． */
  readonly videoId: string
  /** 動画タイトル．取得できない場合は null． */
  readonly title: string | null
  /** 投稿元チャンネルの ID．取得できない場合は null． */
  readonly channelId: string | null
  /** 投稿元チャンネルの表示名．取得できない場合は null． */
  readonly channelTitle: string | null
  /** 公開日時を表す UTC の ISO 8601 文字列．取得できない場合は null． */
  readonly publishedAt: string | null
  /** 動画時間の総秒数．取得できない場合は null． */
  readonly durationSeconds: number | null
  /** サムネイル候補の一覧．候補がない場合は空配列． */
  readonly thumbnails: readonly Thumbnail[]
  /** 動画 ID から組み立てた https://www.youtube.com/watch?v=... 形式の URL． */
  readonly normalizedVideoUrl: string
  /** 短縮していない説明文．取得できない場合は null． */
  readonly description: string | null
  /** API が返したタグの一覧．順序・重複を保持し，タグがない場合は空配列． */
  readonly tags: readonly string[]
}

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
