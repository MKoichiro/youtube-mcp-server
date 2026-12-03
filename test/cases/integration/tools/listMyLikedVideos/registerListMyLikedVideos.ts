import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the selected channel's Liked videos tool. */
export const registerListMyLikedVideosSuite = {
  testFile: 'test/integration/tools/listMyLikedVideos/registerListMyLikedVideos.test.ts',
  cases: {
    definition: {
      id: 'integration.registerListMyLikedVideos.definition',
      title: 'publishes the read-only Liked videos tool before Google is connected',
      condition:
        'An MCP client lists the registered tools before Google authorization is available.',
      expectedResult:
        'The list includes list-my-liked-videos with readOnlyHint set to true, the input schema for first and later pages, and the playlist items output schema. Listing tools does not read authorization.',
    },
    pages: {
      id: 'integration.registerListMyLikedVideos.pages',
      title: 'reads the first and final Liked videos pages using the returned cursor',
      condition:
        'The client requests a first page, then passes only its cursor. Both upstream pages supply entry IDs and positions.',
      expectedResult:
        'Both calls return only videoId and title per row in structured content and JSON text. The first cursor matches the v1.1.0 wire format and reads the final page, which has a null cursor.',
    },
    invalidInput: {
      id: 'integration.registerListMyLikedVideos.invalidInput',
      title: 'rejects mixed first-page and continuation inputs before starting the handler',
      condition: 'The client supplies both pageSize and cursor in one call.',
      expectedResult:
        'The SDK reports an input validation error before the runner or authorization provider is called.',
    },
    authorization: {
      id: 'integration.registerListMyLikedVideos.authorization',
      title: 'reads liked videos after Google login on the same connection',
      condition:
        'The client calls the same registered tool before and after Google authorization is available.',
      expectedResult:
        'The first call returns login guidance with error 3201. The next call reads authorization again and successfully returns a Liked videos page on the same connection.',
    },
  },
} as const satisfies CaseSuite
