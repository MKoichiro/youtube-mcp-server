import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const getToolRequestSignalSuite = {
  testFile: 'test/unit/tools/getToolRequestSignal.test.ts',
  cases: {
    noHttpRequest: {
      id: 'unit.getToolRequestSignal.noHttpRequest',
      title: 'uses the original MCP cancellation signal',
      condition: 'The tool context contains no HTTP request.',
      expectedResult: 'Returns the same AbortSignal object provided by the MCP request.',
      patterns: {
        stdio: { label: 'stdio', condition: 'The context contains no HTTP metadata.' },
        httpWithoutRequest: {
          label: 'HTTP metadata without a request',
          condition: 'The HTTP metadata is present but has no request.',
        },
      },
    },
    httpCancellation: {
      id: 'unit.getToolRequestSignal.httpCancellation',
      title: 'observes the cancellation of the current HTTP tool call',
      condition: 'The context supplies both the MCP signal and the HTTP request.',
      expectedResult:
        'The returned signal is aborted as soon as either source is aborted, with the original reason.',
      patterns: {
        mcpDuring: {
          label: 'MCP cancellation during the call',
          condition: 'The MCP signal is aborted after the helper returns.',
        },
        httpDuring: {
          label: 'HTTP disconnect during the call',
          condition: 'The HTTP request signal is aborted after the helper returns.',
        },
        mcpBefore: {
          label: 'prior MCP cancellation',
          condition: 'The MCP signal is already aborted when the helper is called.',
        },
        httpBefore: {
          label: 'prior HTTP disconnect',
          condition: 'The HTTP request signal is already aborted when the helper is called.',
        },
      },
    },
  },
} as const satisfies CaseSuite
