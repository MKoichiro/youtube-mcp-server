import type { CaseCatalog } from './types.ts'
import { getVideoInfoCancellationSuite } from './integration/tools/getVideoInfoCancellation.ts'
import { caseCheckSuite } from './integration/cases/check.ts'
import { loggingSuite } from './integration/logging/logger.ts'
import { getVideoInfoSuite } from './integration/tools/getVideoInfo.ts'
import { registerGetVideoInfoSuite } from './integration/tools/registerGetVideoInfo.ts'

/** 結合テストの説明定義を，一覧の出力順に集約する． */
export const integrationCases = {
  getVideoInfoCancellation: getVideoInfoCancellationSuite,
  caseCheck: caseCheckSuite,
  logging: loggingSuite,
  getVideoInfo: getVideoInfoSuite,
  registerGetVideoInfo: registerGetVideoInfoSuite,
} as const satisfies CaseCatalog
