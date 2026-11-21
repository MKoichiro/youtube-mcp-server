import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const createMcpServerSuite = {
  testFile: 'test/integration/server/createMcpServer.test.ts',
  cases: {
    publishedTools: {
      id: 'integration.createMcpServer.publishedTools',
      title: 'publishes server information and both registered tools without requesting YouTube',
      condition:
        'A factory-created server connects to a real MCP client through an in-memory transport, and the client lists tools.',
      expectedResult:
        'The configured server information and both read-only tools are published. Video info retains its metadata contract and the transcript tool publishes the video or cursor input and page output. Listing starts no metadata or subtitle retrieval.',
    },
    sharedTranscript: {
      id: 'integration.createMcpServer.sharedTranscript',
      title: 'continues a transcript on a new server and waits for its cleanup on shutdown',
      condition:
        'A client reads the first page of a fixed subtitle and disconnects. A second server uses the same store while acquisition cleanup is pending.',
      expectedResult:
        'The new client reads the remaining timed segment using the first cursor without repeating acquisition. Instance close completes and global shutdown waits for the original cleanup promise.',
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
        'Closing the idle server leaves the active request and both tools accessible on the remaining connection. Lifecycle shutdown aborts the request and waits for tool cleanup without a runtime error.',
    },
  },
} as const satisfies CaseSuite
