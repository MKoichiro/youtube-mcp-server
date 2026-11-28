import type { Result } from '#src/result/index'

import type { TranscriptPage } from './transcriptPage.ts'

/** A successful transcript page or the application error returned while obtaining it. */
export type TranscriptPageResult = Result<TranscriptPage>
