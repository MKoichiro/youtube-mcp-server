import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const getVideoInfoCancellationSuite = {
  testFile: 'test/integration/tools/getVideoInfoCancellation.test.ts',
  cases: {
    propagation: {
      id: 'integration.getVideoInfoCancellation.propagation',
      title: 'propagates MCP cancellation through the tool to fetch',
      condition: 'A real MCP client starts a tool call whose YouTube fetch remains pending.',
      expectedResult:
        'Aborts the fetch signal, rejects the client call, and logs one cancelled API completion and one cancelled tool completion.',
      patterns: {
        clientAbort: {
          label: 'client cancellation',
          condition: 'The client aborts the signal passed to callTool.',
        },
        connectionClose: {
          label: 'connection closure',
          condition: 'The client closes its connection.',
        },
      },
    },
  },
} as const satisfies CaseSuite
