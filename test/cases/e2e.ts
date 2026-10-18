import type { CaseCatalog } from './types.ts'

// E2E テストの説明を集約する．起動条件や実際に比較する値は各テストファイルへ置く．
// patterns の名前はケース ID の末尾になるため，配列の位置や表示名とは独立して保つ．
export const e2eCases = {
  server: {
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
        condition: 'Two MCP tool requests run concurrently with debug logging enabled.',
        expectedResult:
          'Both requests succeed; their two distinct context IDs each connect tool.started, youtube.request.started, youtube.request.completed, and tool.completed in order.',
      },
    },
  },
  shutdown: {
    testFile: 'test/e2e/shutdown.test.ts',
    cases: {
      normalShutdown: {
        id: 'e2e.shutdown.normalShutdown',
        title: 'flushes diagnostics and exits after a shutdown trigger',
        condition: 'The built server receives a supported shutdown trigger after startup.',
        expectedResult:
          'The process exits without signal termination or stdout output, and complete startup and stopping JSON records remain on stderr.',
        patterns: {
          eof: {
            label: 'EOF',
            condition: 'The client closes standard input.',
            expectedResult:
              'The process exits with code 0, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason connection_closed.',
          },
          sigint: {
            label: 'SIGINT',
            condition: 'The process receives SIGINT.',
            expectedResult:
              'The process exits with code 130, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason sigint.',
          },
          sigterm: {
            label: 'SIGTERM',
            condition: 'The process receives SIGTERM.',
            expectedResult:
              'The process exits with code 143, no signal termination, and empty stdout; stderr retains complete startup and stopping JSON records with reason sigterm.',
          },
        },
      },
      delayedCloseFailure: {
        id: 'e2e.shutdown.delayedCloseFailure',
        title: 'retains a delayed close error',
        condition: 'MCP server close rejects asynchronously after a shutdown request.',
        expectedResult:
          'The process records startup, stopping, and MCP_RUNTIME_ERROR diagnostics in order, retains source and application stacks, and omits the external error message.',
        patterns: {
          eof: {
            label: 'after EOF',
            condition: 'Standard input closes before the asynchronous close failure.',
            expectedResult:
              'The process exits with code 0 without signal termination; complete startup, stopping, and MCP_RUNTIME_ERROR records appear in order, retaining source and application stacks but excluding the external message.',
          },
          sigterm: {
            label: 'after SIGTERM',
            condition: 'SIGTERM arrives before the asynchronous close failure.',
            expectedResult:
              'The process exits with code 143 without signal termination; complete startup, stopping, and MCP_RUNTIME_ERROR records appear in order, retaining source and application stacks but excluding the external message.',
          },
        },
      },
      shutdownDeadline: {
        id: 'e2e.shutdown.shutdownDeadline',
        title: 'enforces the deadline when another active handle remains',
        condition: 'An active interval remains after standard input closes.',
        expectedResult:
          'The process exits with code 0 without signal termination within 900 to 3,000 milliseconds after the shutdown request.',
      },
      existingExitCode: {
        id: 'e2e.shutdown.existingExitCode',
        title: 'preserves an existing nonzero exit code',
        condition: 'The process already has exitCode 23 when shutdown begins.',
        expectedResult:
          'The process exits with code 23 without signal termination and preserves that code in the stopping record.',
        patterns: {
          eof: {
            label: 'after EOF',
            condition: 'Standard input closes while exitCode is already 23.',
            expectedResult:
              'The process exits with code 23 without signal termination; the stopping record preserves code 23 and reason connection_closed.',
          },
          sigterm: {
            label: 'after SIGTERM',
            condition: 'SIGTERM arrives while exitCode is already 23.',
            expectedResult:
              'The process exits with code 23 without signal termination; the stopping record preserves code 23 and reason sigterm.',
          },
        },
      },
      firstShutdownReason: {
        id: 'e2e.shutdown.firstShutdownReason',
        title: 'keeps the first shutdown reason when a later signal arrives',
        condition:
          'EOF starts shutdown, close remains pending, and the process then receives SIGINT.',
        expectedResult:
          'SIGINT receipt is acknowledged, but only one stopping record is emitted with the original connection_closed reason and exit code 0.',
      },
    },
  },
} as const satisfies CaseCatalog
