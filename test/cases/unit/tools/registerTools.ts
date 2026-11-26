import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const registerToolsSuite = {
  testFile: 'test/unit/tools/registerTools.test.ts',
  cases: {
    sharedRunner: {
      id: 'unit.registerTools.sharedRunner',
      title: 'registers each tool with one shared runner and returns its wait function',
      condition:
        'registerTools receives an MCP server and a shared set of dependencies for video information, transcripts and playlists.',
      expectedResult:
        'All four tools use the same server and runner. Video info receives the supplied YouTube client, transcripts receive the original dependencies, and both playlist tools receive the same authorization function without calling it. The returned wait function belongs to this runner.',
    },
  },
} as const satisfies CaseSuite
