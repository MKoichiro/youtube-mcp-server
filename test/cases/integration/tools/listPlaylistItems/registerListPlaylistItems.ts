import type { CaseSuite } from '#test/cases/types'

/** Integration cases for registering the playlist items tool. */
export const registerListPlaylistItemsSuite = {
  testFile: 'test/integration/tools/listPlaylistItems/registerListPlaylistItems.test.ts',
  cases: {
    definition: {
      id: 'integration.registerListPlaylistItems.definition',
      title: 'publishes the read-only playlist items tool before Google is connected',
      condition: 'An MCP client lists the registered tools.',
      expectedResult:
        'The tool describes accessible playlists, order and pagination, publishes the first-page and continuation inputs and the page schema, and does not start the runner or read authorization.',
    },
    pages: {
      id: 'integration.registerListPlaylistItems.pages',
      title: 'reads ordered playlist items using the returned cursor',
      condition:
        'The client requests a playlist with page size three, then passes only the returned cursor.',
      expectedResult:
        'Both results contain the normalized playlist ID and preserve row order, duplicates and missing values in structured content and JSON text. Both calls request read access with the runner signal and the second request reuses the page size and list ID.',
      patterns: {
        id: { label: 'raw ID', condition: 'The first call specifies the playlist ID.' },
        url: {
          label: 'playlist URL',
          condition:
            'The first call specifies a YouTube playlist page URL with a sharing parameter.',
        },
      },
    },
    invalidInput: {
      id: 'integration.registerListPlaylistItems.invalidInput',
      title: 'rejects invalid input before reading authorization',
      condition: 'The client calls with arguments outside the published input schema.',
      expectedResult:
        'The SDK reports an input validation error without calling the runner or authorization provider.',
      patterns: {
        missing: { label: 'missing input', condition: 'The input object is empty.' },
        sizeAlone: { label: 'page size alone', condition: 'Only a page size is present.' },
        playlistAndCursor: {
          label: 'playlist and cursor',
          condition: 'The playlist and cursor are both present.',
        },
        sizeAndCursor: {
          label: 'page size and cursor',
          condition: 'The continuation includes a page size.',
        },
        size: { label: 'invalid page size', condition: 'The initial page size exceeds 50.' },
        extra: { label: 'unknown property', condition: 'The initial input includes a channel ID.' },
      },
    },
    reconnect: {
      id: 'integration.registerListPlaylistItems.reconnect',
      title: 'reads an empty list on the same connection after Google login',
      condition:
        'The client requests the same playlist before and after authorization is available.',
      expectedResult:
        'The first call returns login guidance and code 3201 without fetching. The retry returns the empty playlist page using the default size.',
    },
    unavailable: {
      id: 'integration.registerListPlaylistItems.unavailable',
      title: 'distinguishes a denied playlist from an empty list',
      condition: 'The page retrieval reports access denied.',
      expectedResult:
        'The MCP failure contains the public playlist guidance and code 3206 with no structured content.',
    },
    invalidOutput: {
      id: 'integration.registerListPlaylistItems.invalidOutput',
      title: 'rejects an item carrying an unexpected playlist ID',
      condition:
        'The page retrieval returns a row with the normal fields and a playlistId property.',
      expectedResult:
        'The SDK rejects the successful page because only the page itself may carry the playlist ID.',
    },
    cancellation: {
      id: 'integration.registerListPlaylistItems.cancellation',
      title: 'forwards client cancellation to playlist item retrieval',
      condition: 'The client aborts its request after item retrieval starts.',
      expectedResult:
        'The client request rejects and the runner, authorization provider and retrieval observe the same aborted request signal.',
    },
  },
} as const satisfies CaseSuite
