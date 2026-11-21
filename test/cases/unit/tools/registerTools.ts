import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const registerToolsSuite = {
  testFile: 'test/unit/tools/registerTools.test.ts',
  cases: {
    sharedRunner: {
      id: 'unit.registerTools.sharedRunner',
      title: 'registers each tool with one shared runner and returns its wait function',
      condition:
        'registerTools receives an MCP server, YouTube client, transcript store, and cleanup registration function.',
      expectedResult:
        'Registers both tools on the same server with one runner. The video info tool receives the YouTube client, the transcript tool receives the original dependencies, and the returned wait function belongs to the runner.',
    },
  },
} as const satisfies CaseSuite
