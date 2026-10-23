import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const serverSuite = {
  testFile: 'test/e2e/server.test.ts',
  cases: {
    publishedSchemas: {
      id: 'e2e.server.publishedSchemas',
      title: 'publishes get-video-info with its input and output schemas',
      condition: 'A client connects to the built server over stdio and lists its tools.',
      expectedResult:
        'Server metadata and the startup log match package.json, and get-video-info exposes a required string video input and an object output schema.',
    },
    videoInformation: {
      id: 'e2e.server.videoInformation',
      title: 'returns video information through MCP',
      condition:
        'A client sends a shortened URL through MCP while the child process uses a deterministic YouTube response fixture.',
      expectedResult:
        'The client receives normalized metadata and matching JSON text; info logs contain startup and successful tool completion with context and source, without API keys or fetched descriptions.',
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
        'The first request returns input error 2001, and the second succeeds with the requested video ID.',
    },
    httpFailure: {
      id: 'e2e.server.httpFailure',
      title: 'returns a tool error when the YouTube API responds with HTTP 403',
      condition: 'The requested video ID selects a fixture that returns HTTP 403.',
      expectedResult:
        'The client receives a tool error containing 403, and the completion log reports YOUTUBE_HTTP_ERROR with status 403 and code 3003 without exposing the API key.',
    },
    missingApiKey: {
      id: 'e2e.server.missingApiKey',
      title: 'rejects an unusable API key at startup',
      condition: 'The built server process is launched without a usable YOUTUBE_API_KEY setting.',
      expectedResult:
        'Process creation succeeds, but configuration validation aborts server startup with exit code 1 and empty stdout; stderr records CONFIG_MISSING_API_KEY with code 1001 followed by server.stopping.',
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
        'Two MCP tool requests run with debug logging enabled; both fetch responses are held until both requests arrive.',
      expectedResult:
        'Both requests succeed, and both API starts precede either API completion; their two distinct context IDs each connect tool.started, youtube.request.started, youtube.request.completed, and tool.completed in order.',
    },
  },
} as const satisfies CaseSuite
