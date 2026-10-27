import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const createMcpServerSuite = {
  testFile: 'test/integration/server/createMcpServer.test.ts',
  cases: {
    publishedTools: {
      id: 'integration.createMcpServer.publishedTools',
      title: 'publishes server information and the registered tool without requesting YouTube',
      condition:
        'A factory-created server connects to a real MCP client through an in-memory transport, and the client lists tools.',
      expectedResult:
        'The configured server information and one read-only get-video-info tool with the required input and output fields are published; creation, initialization, and listing make no YouTube request.',
    },
    rejectsCreationDuringShutdown: {
      id: 'integration.createMcpServer.rejectsCreationDuringShutdown',
      title: 'rejects server creation as soon as lifecycle shutdown starts',
      condition:
        'The lifecycle close method has been called, but its returned promise has not yet been awaited.',
      expectedResult:
        'The lifecycle immediately reports stopping, the factory throws its shutdown error, and no YouTube request or runtime error is reported.',
    },
    isolatedShutdown: {
      id: 'integration.createMcpServer.isolatedShutdown',
      title: 'isolates server connections and waits for cancelled tool cleanup during shutdown',
      condition:
        'Two factory-created servers share a lifecycle and YouTube client; one has a pending tool call while the other closes, and SDK rejection is held until explicitly released after lifecycle shutdown.',
      expectedResult:
        'Closing the idle server leaves the active request and its connection usable; lifecycle shutdown aborts that request, remains pending until tool cleanup finishes, and completes without a runtime error.',
    },
  },
} as const satisfies CaseSuite
