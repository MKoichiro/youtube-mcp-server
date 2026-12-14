import type { CaseSuite } from '#test/cases/types'

/** Check the search handler against the YouTube SDK and a local HTTP server. */
export const handleSearchYoutubeSuite = {
  testFile: 'test/integration/tools/searchYoutube/handleSearchYoutube.test.ts',
  cases: {
    handlePages: {
      id: 'integration.handleSearchYoutube.handlePages',
      title: 'resolves a handle once and continues a filtered search from an empty page',
      condition:
        'A query, live broadcast filter, region and page size accompany a channel reference. The first result has no candidates but includes a next token. The client supplies only the resulting cursor.',
      expectedResult:
        'One channel lookup and two searches use the API key without OAuth or a video detail request. Both searches keep the resolved channel ID, inferred video type, filters and size. Only the second sends the exact token. The last page carries the video, region and counts with a null cursor.',
      patterns: {
        handle: { label: 'handle', condition: 'The channel is a direct handle.' },
        url: { label: 'channel URL', condition: 'The channel is a streams URL with the handle.' },
      },
    },
    direct: {
      id: 'integration.handleSearchYoutube.direct',
      title: 'searches once without a channel lookup',
      condition: 'The client specifies one criterion. The API returns no results or token.',
      expectedResult:
        'One search requests all three types and the default size of 50 with the specified criterion. The handler returns an empty final page.',
      patterns: {
        id: { label: 'channel ID', condition: 'The client supplies a raw channel ID.' },
        url: { label: 'channel ID URL', condition: 'The videos URL contains a channel ID.' },
        order: {
          label: 'order alone',
          condition: 'The only argument requests newest results first.',
        },
      },
    },
    failure: {
      id: 'integration.handleSearchYoutube.failure',
      title: 'stops at the first failed search operation',
      condition: 'Validation, lookup or retrieval fails.',
      expectedResult: 'Returns the classified failure without a page or any further request.',
      patterns: {
        conflict: {
          label: 'conflicting filters',
          condition: 'The input combines a handle, playlists and the live broadcast filter.',
          expectedResult: 'Returns 2014 before looking up the handle or searching.',
        },
        channel: {
          label: 'invalid channel',
          condition: 'The channel reference is a display name.',
          expectedResult: 'Returns 2009 without contacting YouTube.',
        },
        cursor: {
          label: 'broken cursor',
          condition: 'The continuation is malformed.',
          expectedResult: 'Returns 2015 without contacting YouTube.',
        },
        missing: {
          label: 'missing channel',
          condition: 'The handle lookup returns no match.',
          expectedResult: 'Returns 3235 after the channel lookup without searching.',
        },
        invalidPage: {
          label: 'invalid candidate',
          condition: 'A video lacks its ID and the response includes a token.',
          expectedResult: 'Returns 3006 after one search without a page or cursor.',
        },
      },
    },
    beforeAbort: {
      id: 'integration.handleSearchYoutube.beforeAbort',
      title: 'skips the lookup and search on prior cancellation',
      condition: 'The client supplies a handle and an already aborted signal.',
      expectedResult: 'Rejects with the original cancellation reason without any HTTP request.',
    },
    duringAbort: {
      id: 'integration.handleSearchYoutube.duringAbort',
      title: 'discards a response received after cancellation',
      condition: 'The client cancels the request before the HTTP server sends its response.',
      expectedResult: 'Rejects with the cancellation reason after exactly one HTTP request.',
      patterns: {
        lookup: {
          label: 'during handle lookup',
          condition: 'The response would identify the channel and allow a search.',
        },
        search: {
          label: 'during search',
          condition: 'The response would yield an empty final page.',
        },
      },
    },
  },
} as const satisfies CaseSuite
