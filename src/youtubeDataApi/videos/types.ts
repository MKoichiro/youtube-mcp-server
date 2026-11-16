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
 * 統計値．各値は uint64 の値を表す 10 進数字の文字列で，数値へ変換しない．全フィールドを必ず持つ．
 *
 * @remarks
 * API が値を返さない場合は null にする．
 * 例えばコメントが無効な動画では，commentCount を返さない（2026-11-14 の実 API 確認）．
 * 欠損を "0" とはみなさない．
 */
export type VideoStatistics = {
  /** 再生回数．取得できない場合は null． */
  readonly viewCount: string | null
  /** 高評価数．取得できない場合は null． */
  readonly likeCount: string | null
  /** コメント数．取得できない場合は null． */
  readonly commentCount: string | null
}

/**
 * snippet.liveBroadcastContent が表す，配信の状態．
 *
 * @remarks
 * none は配信ではない動画と配信が終わった動画の両方を表し，両者を区別しない．
 * 配信が終わったかどうかは，LiveStreamingDetails の actualEndTime で判断できる．
 */
export type LiveStatus = 'none' | 'upcoming' | 'live'

/** 配信の予定・開始・終了の日時．各値は UTC の ISO 8601 文字列．全フィールドを必ず持つ． */
export type LiveStreamingDetails = {
  /** 配信の開始予定日時．取得できない場合は null． */
  readonly scheduledStartTime: string | null
  /** 配信を実際に開始した日時．開始前などで取得できない場合は null． */
  readonly actualStartTime: string | null
  /** 配信を実際に終了した日時．終了前などで取得できない場合は null． */
  readonly actualEndTime: string | null
}

/**
 * parseVideosResponse が YouTube API の応答から検証・変換して返す，動画 1 本分の情報．
 *
 * @remarks
 * 全フィールドを必ず持ち，取得できない任意項目は原則として null にする．
 * サムネイル候補やタグがない場合は空配列となり，thumbnails と tags 自体は null を含まない．
 * statistics と liveStreamingDetails は常にオブジェクトとし，取得できない値を null にする．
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
  /** 動画時間の総秒数．取得できない場合と，配信中・配信予定で長さが決まっていない場合は null． */
  readonly durationSeconds: number | null
  /** サムネイル候補の一覧．候補がない場合は空配列． */
  readonly thumbnails: readonly Thumbnail[]
  /** 動画 ID から組み立てた https://www.youtube.com/watch?v=... 形式の URL． */
  readonly normalizedVideoUrl: string
  /** 再生回数・高評価数・コメント数． */
  readonly statistics: VideoStatistics
  /** 自動生成以外の字幕がある場合に true．自動生成字幕だけの動画は false．取得できない場合は null． */
  readonly hasManualCaptions: boolean | null
  /** 動画のタイトルと説明文の既定言語．返した文章の言語ではない．取得できない場合は null． */
  readonly defaultLanguage: string | null
  /** 動画の既定の音声言語．取得できない場合は null． */
  readonly defaultAudioLanguage: string | null
  /** 配信の状態．取得できない場合は null． */
  readonly liveStatus: LiveStatus | null
  /** 配信の予定・開始・終了の日時． */
  readonly liveStreamingDetails: LiveStreamingDetails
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
