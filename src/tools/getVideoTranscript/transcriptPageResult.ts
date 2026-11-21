import type { Result } from '#src/result/index'

import type { TranscriptPage } from './transcriptPage.ts'

/** 成功時は字幕の返却ページ，失敗時はページ取得で判定した AppError を持つ． */
export type TranscriptPageResult = Result<TranscriptPage>
