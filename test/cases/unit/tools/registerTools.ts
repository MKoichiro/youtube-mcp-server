import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const registerToolsSuite = {
  testFile: 'test/unit/tools/registerTools.test.ts',
  cases: {
    sharedRunner: {
      id: 'unit.registerTools.sharedRunner',
      title: 'registers each tool with one shared runner and returns its wait function',
      condition:
        'registerTools receives an MCP server and a shared set of dependencies for public search, video information, transcripts, video analysis, playlists and comments.',
      expectedResult:
        'All 21 tools use the same server and runner. Public search, video info, public channel playlists playlist items and connected channels receive the shared API-key client. The channel listing receives the store reader without invoking it. Transcripts and video analysis receive the original dependencies, and video analysis is registered right after transcripts. The playlist and comment tools that support OAuth receive the same authorization function without calling it. The returned wait function belongs to this runner.',
    },
  },
} as const satisfies CaseSuite
