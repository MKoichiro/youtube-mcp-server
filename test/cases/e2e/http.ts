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
      condition:
        'The common entrypoint receives --transport stdio and invalid HTTP settings. A temporary credential store starts empty, then supplies read-only and read-write fixture grants in turn.',
      expectedResult:
        'The stdio client receives item error 2001 in a wrapped video information result and a text-only transcript error for the same invalid reference. It discovers 26 tools. 16 are read-only, four writes are marked non-idempotent and six are marked destructive. Before linking, liked videos return login error 3201 without structured content, and playlist creation and video addition return 3201 with structured notExecuted results. Public pages return four fields per entry in structured content and JSON text, including null for each unavailable ID or position. The advertised match array accepts one to ten strings. An unlinked search containing an ID, its URL and an invalid reference returns one match and input error 2001 in structured content and JSON text. Combining match with the public cursor is rejected, and the cursor alone still advances the regular listing. Private pages use the same four fields with read-only access. Playlist inputs and URLs are validated. With read-write access, the client reads only the video ID and title for one liked entry, creates a private playlist and adds the video. Each write response and the successful liked page have matching structured content and JSON text. Both subtitle tools publish read-only schemas and reject invalid inputs. An invalid video returns 2001 with or without transcript preferences, mixed continuations fail validation and an invalid cursor alone returns 2006.',
    },
    commonEntrypoint: {
      id: 'e2e.http.commonEntrypoint',
      title: 'selects HTTP through the common entrypoint and publishes tools',
      condition:
        'The built common entrypoint receives --transport http with an OS-assigned loopback port and fixed Google responses. A temporary credential store starts empty, then supplies read-only and read-write fixture grants in turn.',
      expectedResult:
        'On MCP 2025-11-25, the HTTP client receives item error 2001 in a wrapped video information result and a text-only transcript error for the same invalid reference. It sees the server identity, the video schema and 26 tools. 16 are read-only, four writes are marked non-idempotent and six are marked destructive. Before linking, liked videos return login error 3201 without structured content, and playlist creation and video addition return 3201 with structured notExecuted results. Public pages return four fields per entry in structured content and JSON text, including null for each unavailable ID or position. The advertised match array accepts one to ten strings. An unlinked search containing an ID, its URL and an invalid reference returns one match and input error 2001 in structured content and JSON text. Combining match with the public cursor is rejected, and the cursor alone still advances the regular listing. Private pages use the same four fields with read-only access. Playlist inputs and URLs are validated. With read-write access, the client reads only the video ID and title for one liked entry, creates a private playlist and adds the video. Each write response and the successful liked page have matching structured content and JSON text. The log reports the actual port and stdout stays empty. Both subtitle tools publish read-only schemas and reject invalid inputs. An invalid video returns 2001 with or without transcript preferences, mixed continuations fail validation and an invalid cursor alone returns 2006.',
    },
    modernPlaylistContract: {
      id: 'e2e.http.modernPlaylistContract',
      title: 'preserves existing tool outputs and playlist search over HTTP protocol 2026-07-28',
      condition:
        'A client pins the 2026-07-28 protocol and calls the built HTTP server with no grant, a read-only grant, then a writable grant against the fixed Google responses.',
      expectedResult:
        'An invalid video yields an item error in a native array and matching JSON text. The transcript call returns only the public error. The regular playlist page, filtered matches and mixed-input rejection remain distinct. Owned and liked pages, playlist creation and video addition preserve their expected fields and authorization behavior. Both subtitle tools publish read-only schemas and reject invalid inputs. An invalid video returns 2001 with or without transcript preferences, mixed continuations fail validation and an invalid cursor alone returns 2006.',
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
