import type { CaseSuite } from '#test/cases/types'

/** Public search and video selection through both transports of the built MCP server. */
export const searchYoutubeSuite = {
  testFile: 'test/e2e/searchYoutube.test.ts',
  cases: {
    pages: {
      id: 'e2e.searchYoutube.pages',
      title: 'continues a public search and requests details for a selected video',
      condition:
        'The client discovers search-youtube, searches by text, follows the cursor and passes a video ID to get-video-info. It also sends malformed input, conflicting criteria, an invalid cursor and a query whose response contains an unidentified item.',
      expectedResult:
        'Each page is an object matching its JSON text. Two API-key searches return the mixed first page and the final video. Only the separate metadata call fetches the video details. The SDK rejects the input shape without a tool code. Criteria and cursor errors return 2014 and 2015 without a request. The malformed page fails as a whole with 3006.',
      patterns: {
        stdioLegacy: { label: 'stdio 2025-11-25', condition: 'Stdio uses the legacy protocol.' },
        stdioModern: { label: 'stdio 2026-07-28', condition: 'Stdio uses the pinned protocol.' },
        httpLegacy: { label: 'HTTP 2025-11-25', condition: 'Streamable HTTP uses a session.' },
        httpModern: {
          label: 'HTTP 2026-07-28',
          condition: 'Streamable HTTP runs without a session.',
        },
      },
    },
  },
} as const satisfies CaseSuite
