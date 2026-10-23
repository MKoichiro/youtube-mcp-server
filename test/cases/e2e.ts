import { serverSuite } from './e2e/server.ts'
import { shutdownSuite } from './e2e/shutdown.ts'
import type { CaseCatalog } from './types.ts'

/** E2E テストの説明定義を，一覧の出力順に集約する． */
export const e2eCases = {
  server: serverSuite,
  shutdown: shutdownSuite,
} as const satisfies CaseCatalog
