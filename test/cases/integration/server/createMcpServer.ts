import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createMcpServerSuite = {
  testFile: 'test/integration/server/createMcpServer.test.ts',
  cases: {
    publishedTools: {
      id: 'integration.createMcpServer.publishedTools',
      title:
        'publishes server information and all seven registered tools without reading authorization or requesting YouTube',
      condition:
        'A factory-created server connects to a real MCP client through an in-memory transport, and the client lists tools.',
      expectedResult:
        'The client sees the configured server information, five read-only tools and two non-idempotent write tools with their inputs and outputs, including both the regular page and filtered playlist item schemas. Listing tools starts no authorization, metadata or subtitle retrieval.',
    },
    sharedTranscript: {
      id: 'integration.createMcpServer.sharedTranscript',
      title: 'continues a transcript on a new server and waits for its cleanup on shutdown',
      condition:
        'A client reads the first page of a fixed subtitle and disconnects. A second server uses the same store while acquisition cleanup is pending.',
      expectedResult:
        'The new client reads the remaining timed segment using the first cursor without repeating acquisition. Instance close completes and global shutdown waits for the original cleanup promise.',
    },
    playlistShutdown: {
      id: 'integration.createMcpServer.playlistShutdown',
      title: 'waits for a cancelled playlist request during lifecycle shutdown',
      condition:
        'The client starts a playlist tool and its authorization provider stays pending as shutdown closes the connection.',
      expectedResult:
        'The client request rejects and the provider receives the cancellation signal. Shutdown completes only after the provider finishes, without reporting a runtime error.',
      patterns: {
        playlists: {
          label: 'owned playlists',
          condition: 'The pending tool is list-my-playlists.',
        },
        items: {
          label: 'playlist items',
          condition:
            'The pending list-playlist-items continuation uses an OAuth cursor and sends no API-key request.',
        },
        liked: {
          label: 'liked videos',
          condition: 'The first list-my-liked-videos page is waiting for read access.',
        },
        create: {
          label: 'playlist creation',
          condition: 'The create-playlist request is waiting for write access.',
        },
        add: {
          label: 'video addition',
          condition: 'The add-videos-to-playlist request is waiting for write access.',
        },
      },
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
        'Closing the idle server leaves the active request and all seven tools accessible on the remaining connection. Lifecycle shutdown aborts the request and waits for tool cleanup without a runtime error.',
    },
  },
} as const satisfies CaseSuite
