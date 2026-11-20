import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

/** 取得した字幕と，各返却ページに共通する動画・字幕の情報．すべてのキーを必須とする． */
export type TranscriptMetadata = {
  /** 正規化済みの動画 ID． */
  readonly videoId: string
  /** 選んだ字幕の正規化済み言語コード．言語不明なら null． */
  readonly language: string | null
  /** 投稿者字幕は manual，自動生成字幕は automatic． */
  readonly subtitleType: 'manual' | 'automatic'
}

/**
 * 取得結果 1 件として保持する，ページ分割前の字幕データ．
 *
 * @remarks
 * 取得結果 ID，最終利用時刻，容量の計数値は，保持処理が別に管理する．
 * readonly は型による変更の制限であり，実行時のコピーや凍結は行わない．
 */
export type TranscriptData = TranscriptMetadata & {
  /** convertWebVtt が返した順序の字幕区間．部分エラーも保持し，0 件なら空配列． */
  readonly segments: readonly TranscriptSegment[]
}
