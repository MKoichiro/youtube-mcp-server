import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const serverSuite = {
  testFile: 'test/e2e/server.test.ts',
  cases: {
    publishedSchemas: {
      id: 'e2e.server.publishedSchemas',
      title: 'publishes get-video-info with its input and output schemas',
      condition:
        'A client connects over stdio to the built startup function through the test-only client factory and lists its tools.',
      expectedResult:
        'Server metadata and the startup log match package.json, and get-video-info exposes a required videos array input and an object output schema.',
    },
    videoInformation: {
      id: 'e2e.server.videoInformation',
      title: 'returns video information through MCP',
      condition:
        'A client sends a shortened URL through MCP; the child uses the real YouTube SDK against a deterministic HTTP fixture owned by the parent.',
      expectedResult:
        'The client receives normalized metadata and matching JSON text; info logs contain startup and successful tool completion with context and source, without API keys or fetched descriptions; one HTTP request contains the API key after startup trimming.',
    },
    multipleVideos: {
      id: 'e2e.server.multipleVideos',
      title: 'returns input-ordered items for several videos through MCP',
      condition:
        'A client requests a duplicated valid ID, an invalid string, and a video the API omits in one call.',
      expectedResult:
        'One API request sends the two unique IDs, and the four items follow the input order with video information, input error 2001, or a null result.',
    },
    appliedOptions: {
      id: 'e2e.server.appliedOptions',
      title: 'applies local and global options through stdio',
      condition:
        'A client sends two inputs for the same video with different local options and a global language to the child process.',
      expectedResult:
        'One API request sends hl=ja; the first item has the localized title, a shortened description, and tags, the second omits the description, its flag, and tags, and the JSON text matches the structured result.',
      patterns: {
        legacy: {
          label: 'protocol 2025-11-25',
          condition: 'The client uses the legacy protocol, so the SDK wraps the structured array.',
        },
        modern: {
          label: 'protocol 2026-07-28',
          condition: 'The client pins protocol 2026-07-28, so the structured array is not wrapped.',
        },
      },
    },
    invalidInputType: {
      id: 'e2e.server.invalidInputType',
      title: 'rejects a non-string video through the registered input schema',
      condition: 'The MCP request supplies a numeric video value.',
      expectedResult:
        'The registered schema returns one input validation error without structured content.',
    },
    continuesAfterInvalidVideo: {
      id: 'e2e.server.continuesAfterInvalidVideo',
      title: 'continues serving requests after an invalid video input',
      condition:
        'A client sends an invalid video string and then a valid ID over the same connection.',
      expectedResult:
        'The first request returns an item with input error 2001 without an API request, and the second succeeds with the requested video ID.',
    },
    httpFailure: {
      id: 'e2e.server.httpFailure',
      title: 'returns a tool error when the YouTube API responds with HTTP 403',
      condition: 'The requested video ID selects a fixture that returns HTTP 403.',
      expectedResult:
        'The client receives permission error 3009, and the completion log reports YOUTUBE_PERMISSION_ERROR with status 403 and code 3009 after one HTTP request, without exposing the API key.',
    },
    normalEntrypoint: {
      id: 'e2e.server.normalEntrypoint',
      title: 'ignores invalid HTTP settings when the normal stdio entrypoint starts and closes',
      condition:
        'The client starts dist/src/index.js directly with a dummy API key and invalid HTTP_PORT, HTTP_ALLOWED_HOSTS, and HTTP_ALLOWED_ORIGINS settings, checks capabilities, lists tools, and closes without calling a tool.',
      expectedResult:
        'The stdio server starts with the invalid HTTP settings, publishes its metadata and tools capability, and lists exactly get-video-info, get-video-transcript, list-my-playlists, and list-playlist-items. The client observes closure, and the server logs only startup and CONNECTION_CLOSED shutdown with exitCode 0.',
    },
    missingApiKey: {
      id: 'e2e.server.missingApiKey',
      title: 'rejects an unusable API key at startup',
      condition: 'The built server process is launched without a usable YOUTUBE_API_KEY setting.',
      expectedResult:
        'Process creation succeeds, but configuration validation aborts server startup with exit code 1 and empty stdout; stderr records CONFIG_MISSING_API_KEY with code 1001, its first stack frame in src/config.ts, and the log source in src/runtime/runApplication.ts, followed by server.stopping.',
      patterns: {
        missing: {
          label: 'missing API key',
          condition: 'YOUTUBE_API_KEY is not present in the environment.',
        },
        empty: {
          label: 'empty API key',
          condition: 'YOUTUBE_API_KEY is an empty string.',
        },
        whitespaceOnly: {
          label: 'whitespace-only API key',
          condition: 'YOUTUBE_API_KEY contains only spaces, a tab, and a newline.',
        },
      },
    },
    concurrentContext: {
      id: 'e2e.server.concurrentContext',
      title: 'correlates API and tool events separately for concurrent requests',
      condition:
        'Two MCP tool requests use the real YouTube SDK with debug logging; the parent HTTP fixture holds both responses until both requests arrive.',
      expectedResult:
        'Both requests succeed, and both API starts precede either API completion; their two distinct context IDs each connect tool.started, youtube.request.started, youtube.request.completed, and tool.completed in order.',
    },
  },
} as const satisfies CaseSuite
