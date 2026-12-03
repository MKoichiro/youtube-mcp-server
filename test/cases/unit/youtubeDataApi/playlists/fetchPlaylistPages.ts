import type { CaseSuite } from '#test/cases/types'

const methods = {
  playlists: { label: 'playlists', condition: 'The caller lists the active channel playlists.' },
  items: { label: 'playlist items', condition: 'The caller lists the specified playlist items.' },
} as const

/** Check one-page playlist and item retrieval, network and parser handoffs, and cancellation precedence. */
export const fetchPlaylistPagesSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/fetchPlaylistPages.test.ts',
  cases: {
    fetch: {
      id: 'unit.fetchPlaylistPages.fetch',
      title: 'requests a single page with the right SDK method and parses the returned body',
      condition: 'The request specifies a page size and the SDK returns a valid response.',
      expectedResult:
        'Passes the caller signal, SDK method, authentication method, and actual token presence to the shared request. The SDK receives the matching parameters and stream options with redirects disabled. Only the matching parser receives the body and its result is returned. Playlist item results include the item ID, one-based position, video ID, and title.',
      patterns: {
        firstPlaylists: {
          label: 'first playlists page',
          condition: 'Lists owned playlists without a token.',
        },
        nextPlaylists: {
          label: 'next playlists page',
          condition: 'Lists owned playlists with the supplied token.',
        },
        firstItems: {
          label: 'first items page',
          condition: 'Lists the specified playlist items using OAuth without a token.',
        },
        nextItems: {
          label: 'next items page',
          condition:
            'Lists the specified playlist items using OAuth with the same ID and supplied token.',
        },
        firstApiKeyItems: {
          label: 'first items page with an API key',
          condition: 'Lists playlist items using an API key without a token.',
        },
        nextApiKeyItems: {
          label: 'next items page with an API key',
          condition: 'Lists playlist items using an API key with the same ID and supplied token.',
        },
      },
    },
    fetchFailure: {
      id: 'unit.fetchPlaylistPages.fetchFailure',
      title: 'returns the same failed request result',
      condition: 'The shared request resolves to an HTTP failure.',
      expectedResult: 'Returns the original failure object without invoking either parser.',
      patterns: methods,
    },
    invalidResponse: {
      id: 'unit.fetchPlaylistPages.invalidResponse',
      title: 'returns the parser failure for a malformed response',
      condition: 'The request succeeds but the items field is null.',
      expectedResult:
        'Returns the same failure object from the parser, including code 3006 and the invalid field path.',
      patterns: methods,
    },
    preAborted: {
      id: 'unit.fetchPlaylistPages.preAborted',
      title: 'propagates cancellation before the SDK call',
      condition: 'The incoming signal is already aborted before fetching.',
      expectedResult: 'Rejects with the original reason and calls neither list method nor parser.',
      patterns: methods,
    },
    completedFetch: {
      id: 'unit.fetchPlaylistPages.completedFetch',
      title: 'checks for cancellation as soon as the shared request resolves',
      condition:
        'The shared request is resolved and the caller cancels before the page fetch resumes.',
      expectedResult:
        'Rejects with the same cancellation reason before parsing or returning the resolved result.',
      patterns: {
        playlistsSuccess: {
          label: 'playlists success',
          condition: 'The playlists request succeeds.',
        },
        playlistsFailure: { label: 'playlists failure', condition: 'The playlists request fails.' },
        itemsSuccess: { label: 'playlist items success', condition: 'The item request succeeds.' },
        itemsFailure: { label: 'playlist items failure', condition: 'The item request fails.' },
      },
    },
  },
} as const satisfies CaseSuite
