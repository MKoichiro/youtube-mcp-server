import type { TranscriptSegment } from '#src/ytDlp/transcript/transcriptSegment'

import type { TranscriptMetadata } from './transcriptData.ts'

/**
 * 返却ページに載せる字幕区間，または長い本文を分割した断片．
 *
 * @remarks
 * 分割していない区間は partial を省略する．false・null・undefined は設定しない．
 * 分割した区間は，最後を含む全断片に partial: true を付ける．
 * 断片の text は必ず文字列とし，元の時刻と error をそのまま引き継ぐ．
 */
export type TranscriptPageSegment =
  | (TranscriptSegment & { readonly partial?: never })
  | (TranscriptSegment & { readonly text: string; readonly partial: true })

/** 字幕の返却データ 1 ページ．共通情報を含むすべてのキーを必須とする． */
export type TranscriptPage = TranscriptMetadata & {
  /** 元の区間順・本文順に並ぶ，このページの区間または断片． */
  readonly segments: readonly TranscriptPageSegment[]
  /** 続きの取得にそのまま渡す文字列．最後のページでは null． */
  readonly nextCursor: string | null
}
