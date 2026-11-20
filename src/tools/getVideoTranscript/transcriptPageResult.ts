import type { Result } from '#lib/result/index'

import type { TranscriptPage } from './transcriptPage.ts'

/** ページ取得で判定できる失敗理由．公開エラー番号やメッセージへの変換は Tool 側で行う． */
export type TranscriptPageFailureReason =
  'invalid-cursor' | 'transcript-unavailable' | 'page-too-large' | 'transcript-too-large'

/** 成功時は返却ページ，失敗時はページ取得の失敗理由を持つ． */
export type TranscriptPageResult = Result<TranscriptPage, TranscriptPageFailureReason>
