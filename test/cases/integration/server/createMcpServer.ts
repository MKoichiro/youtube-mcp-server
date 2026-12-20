import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createMcpServerSuite = {
  testFile: 'test/integration/server/createMcpServer.test.ts',
  cases: {
    publishedTools: {
      id: 'integration.createMcpServer.publishedTools',
      title:
        'publishes server information and all 25 registered tools without reading authorization, requesting YouTube or calling Gemini',
      condition:
        'A factory-created server with a stub video analyzer connects to a real MCP client through an in-memory transport, and the client lists tools.',
      expectedResult:
        'The client sees the configured server information, 15 read-only and 10 write tools, including six destructive tools. Their input and output schemas cover public search, video analysis, public channel playlists, regular and filtered playlist items, connected channels, public and owner channel details, subscription pages and checks, parent comments and replies, comment writes and status-specific playlist management results including moves. Listing tools starts no authorization, metadata or subtitle retrieval, or video analysis.',
    },
    publishedInput: {
      id: 'integration.createMcpServer.publishedInput',
      title: 'applies the input contract advertised by the complete server',
      condition:
        'A client checks paired inputs against the schema from tools/list and calls the same tool with both. Search conditions conflict, references are intentionally invalid and no Gemini API key is configured, so accepted shapes can be distinguished from SDK rejection without reading YouTube or calling Gemini.',
      expectedResult:
        'The advertised schema accepts the first shape and rejects the second. The first call returns its application-level condition, reference, cursor or configuration error, and the second returns an SDK input validation error. Neither reads authorization.',
      patterns: {
        search: {
          label: 'search targets',
          condition: 'A playlist array conflicts with a video filter, or types is a string.',
        },
        searchContinuation: {
          label: 'search continuation',
          condition: 'An invalid search cursor is passed alone or alongside a new query.',
        },
        regular: { label: 'regular item page', condition: 'The page size is one or zero.' },
        match: {
          label: 'filtered item search',
          condition: 'The search includes match alone or combines it with pageSize.',
        },
        channel: {
          label: 'channel first page',
          condition: 'The channel is passed with a page size or with a cursor.',
        },
        continuation: {
          label: 'channel continuation',
          condition: 'A cursor is supplied alone or with a page size.',
        },
        threads: {
          label: 'parent comments for a channel',
          condition: 'The channel listing uses time order or requests relevance order.',
        },
        replies: {
          label: 'comment reply continuation',
          condition: 'A cursor is supplied alone or alongside a parent comment ID.',
        },
        move: {
          label: 'playlist entry move',
          condition: 'The requested playlist position is one or zero.',
        },
        remove: {
          label: 'entry removal',
          condition: 'The entry ID array contains one entry or is empty.',
        },
        update: {
          label: 'playlist update',
          condition: 'The playlist reference includes an empty description edit or no edits.',
        },
        updateLanguage: {
          label: 'original language or text selector alone',
          condition:
            'The request assigns the original language or only selects a language for a text edit.',
        },
        delete: {
          label: 'playlist deletion',
          condition: 'The playlist is supplied alone or with an extra list of entry IDs.',
        },
        analysis: {
          label: 'video analysis',
          condition: 'The question contains text or only whitespace.',
        },
      },
    },
    commentInputs: {
      id: 'integration.createMcpServer.commentInputs',
      title: 'validates connected channel and comment write calls before accessing the store',
      condition:
        'A client checks valid and invalid arguments for all five tools. The channel list is empty and write authorization reports a channel mismatch.',
      expectedResult:
        'Invalid requests fail before any store access. The empty list succeeds. All four write calls check the expected ID and return notExecuted with 3237. Responses match the advertised schemas and JSON text.',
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
      title: 'waits for a cancelled playlist or comment request during lifecycle shutdown',
      condition:
        'The client starts a playlist or comment tool and its authorization provider stays pending as shutdown closes the connection.',
      expectedResult:
        'The client request rejects and the provider receives the cancellation signal. Shutdown completes only after the provider finishes, without reporting a runtime error.',
      patterns: {
        post: {
          label: 'parent comment write',
          condition: 'The post-comment request is waiting for write access.',
        },
        playlists: {
          label: 'owned playlists',
          condition: 'The pending tool is list-my-playlists.',
        },
        items: {
          label: 'playlist items',
          condition:
            'The pending list-playlist-items continuation uses an OAuth cursor and sends no API-key request.',
        },
        threads: {
          label: 'parent comments',
          condition: 'The video listing is waiting for comment read access.',
        },
        replies: {
          label: 'comment replies',
          condition: 'The reply listing is waiting for comment read access.',
        },
        move: {
          label: 'playlist entry move',
          condition: 'The move-playlist-item request is waiting for write access.',
        },
        liked: {
          label: 'liked videos',
          condition: 'The first list-my-liked-videos page is waiting for read access.',
        },
        create: {
          label: 'playlist creation',
          condition: 'The create-playlist request is waiting for write access.',
        },
        remove: {
          label: 'entry removal',
          condition: 'The remove-videos-from-playlist request is waiting for write access.',
        },
        update: {
          label: 'playlist update',
          condition: 'The update-playlist request is waiting for write access.',
        },
        delete: {
          label: 'playlist deletion',
          condition: 'The delete-playlist request is waiting for write access.',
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
        'Closing the idle server leaves the active request and all 25 tools accessible on the remaining connection. Lifecycle shutdown aborts the request and waits for tool cleanup without a runtime error.',
    },
  },
} as const satisfies CaseSuite
