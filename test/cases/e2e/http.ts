import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const httpSuite = {
  testFile: 'test/e2e/http.test.ts',
  cases: {
    invalidArguments: {
      id: 'e2e.http.invalidArguments',
      title: 'rejects invalid CLI arguments before starting a transport',
      condition: 'The built common entrypoint receives invalid startup arguments.',
      expectedResult:
        'The process exits with code 1 and empty stdout, recording INVALID_ARGUMENTS without starting a server.',
      patterns: {
        unknown: { label: 'unknown option', condition: 'An unknown option is supplied.' },
        missing: { label: 'missing transport value', condition: '--transport has no value.' },
        invalid: {
          label: 'unsupported transport',
          condition: 'The transport value is unsupported.',
        },
        positional: {
          label: 'positional argument',
          condition: 'A positional argument is supplied.',
        },
      },
    },
    invalidConfiguration: {
      id: 'e2e.http.invalidConfiguration',
      title: 'rejects invalid HTTP startup configuration',
      condition: 'The built common entrypoint selects HTTP with an invalid environment setting.',
      expectedResult:
        'The process exits with code 1 and empty stdout, records the expected configuration error, and does not start listening.',
      patterns: {
        apiKey: { label: 'missing API key', condition: 'YOUTUBE_API_KEY is absent.' },
        port: {
          label: 'zero port',
          condition: 'HTTP_PORT is zero; ephemeral ports are not an environment feature.',
        },
        hosts: { label: 'invalid host allowlist', condition: 'HTTP_ALLOWED_HOSTS contains a URL.' },
        origins: {
          label: 'invalid origin allowlist',
          condition: 'HTTP_ALLOWED_ORIGINS contains a wildcard.',
        },
      },
    },
    occupiedPort: {
      id: 'e2e.http.occupiedPort',
      title: 'classifies a real listening failure at the common HTTP entrypoint',
      condition:
        'A local listener keeps its port bound while the built common entrypoint tries to start HTTP on that same port.',
      expectedResult:
        'Startup fails with HTTP_SERVER_ERROR 9003 and EADDRINUSE diagnostics, then stops with reason HTTP_SERVER_ERROR and code 1; stdout and the API key remain absent while the cause code remains available for diagnostics.',
    },
    explicitStdio: {
      id: 'e2e.http.explicitStdio',
      title: 'selects stdio explicitly without validating HTTP settings',
      condition: 'The common entrypoint receives --transport stdio and invalid HTTP settings.',
      expectedResult:
        'The real stdio client lists all four tools, validates page sizes and initial or continuation inputs for both playlist tools, reads both public item pages by API key before login, and receives login guidance for owned playlists and private items. After linking, it reads both private pages on the same connection. A playlist URL matches its ID and a URL without the ID is rejected.',
    },
    commonEntrypoint: {
      id: 'e2e.http.commonEntrypoint',
      title: 'selects HTTP through the common entrypoint and publishes tools',
      condition:
        'The built common entrypoint receives --transport http with an OS-assigned loopback port, a temporary credential record, and fixed Google responses.',
      expectedResult:
        'The real HTTP client sees all four tools, the server identity and video schema. It verifies playlist page size boundaries, initial and continuation inputs, reads both pages of a public playlist before login, and verifies login guidance and successful private reads after linking. A playlist URL matches its ID and a URL missing the ID is rejected. The log reports the actual port and stdout stays empty.',
    },
    videoInformation: {
      id: 'e2e.http.videoInformation',
      title: 'returns video metadata through HTTP and the real YouTube SDK',
      condition:
        'A real HTTP MCP client calls get-video-info; the injected SDK client targets a local YouTube fixture.',
      expectedResult:
        'The response contains normalized metadata and matching JSON text, the SDK sends the trimmed API key, and stdout and private metadata remain absent from logs.',
    },
    appliedOptions: {
      id: 'e2e.http.appliedOptions',
      title: 'applies local and global options through HTTP',
      condition:
        'A real HTTP MCP client sends two inputs for the same video with different local options and a global language.',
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
  },
} as const satisfies CaseSuite
