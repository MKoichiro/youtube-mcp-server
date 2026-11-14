import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const registerToolsSuite = {
  testFile: 'test/unit/tools/registerTools.test.ts',
  cases: {
    sharedRunner: {
      id: 'unit.registerTools.sharedRunner',
      title: 'registers each tool with one shared runner and returns its wait function',
      condition: 'registerTools is called once for an MCP server and a YouTube client.',
      expectedResult:
        'Creates one runner, registers get-video-info with the same server, YouTube client, and runTool, and returns the waitForTools of that runner.',
    },
  },
} as const satisfies CaseSuite
