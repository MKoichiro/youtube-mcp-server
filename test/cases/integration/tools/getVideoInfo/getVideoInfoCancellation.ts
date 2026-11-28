import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const getVideoInfoCancellationSuite = {
  testFile: 'test/integration/tools/getVideoInfo/getVideoInfoCancellation.test.ts',
  cases: {
    propagation: {
      id: 'integration.getVideoInfoCancellation.propagation',
      title: 'propagates MCP cancellation through the tool to the YouTube SDK request',
      condition:
        'A real MCP client starts a tool call; the real YouTube SDK reaches a local HTTP server that keeps the response pending.',
      expectedResult:
        'Closes the single HTTP request before fixture cleanup, rejects the client call, finishes the tool, and logs one cancelled API completion and one cancelled tool completion without private data.',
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
