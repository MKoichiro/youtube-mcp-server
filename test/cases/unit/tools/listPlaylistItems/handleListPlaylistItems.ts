import type { CaseSuite } from '#test/cases/types'

/** Trace authorization, page retrieval and final channel validation for playlist items. */
export const handleListPlaylistItemsSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/handleListPlaylistItems.test.ts',
  cases: {
    empty: {
      id: 'unit.handleListPlaylistItems.empty',
      title: 'confirms an empty final page using the default request size',
      condition:
        'The first request omits the page size and the requested playlist contains no items.',
      expectedResult:
        'Requests read access and fetches once with the active client, request signal and size 50, then confirms the channel and returns an empty page with the normalized playlist ID and a null cursor.',
      patterns: {
        id: { label: 'raw ID', condition: 'The first request contains a playlist ID.' },
        url: {
          label: 'shared URL',
          condition: 'The first request contains the playlist page URL with a sharing parameter.',
        },
      },
    },
    continuation: {
      id: 'unit.handleListPlaylistItems.continuation',
      title: 'uses the public cursor to continue with the original request settings',
      condition:
        'A first page has a repeated video and a row with a missing ID, plus a next page token. The client passes the returned cursor alone.',
      expectedResult:
        'Keeps all rows in order. The cursor restores the playlist ID, size and token; the empty final page still identifies the playlist.',
    },
    invalidPlaylist: {
      id: 'unit.handleListPlaylistItems.invalidPlaylist',
      title: 'rejects a playlist page URL without a list ID',
      condition: 'The first request specifies a playlist page without its list query parameter.',
      expectedResult: 'Returns code 2007 without fetching or confirming.',
    },
    invalidCursor: {
      id: 'unit.handleListPlaylistItems.invalidCursor',
      title: 'rejects an invalid cursor before fetching or confirming',
      condition: 'An authorized request includes a cursor that cannot continue this tool.',
      expectedResult: 'Returns code 2008 without fetching a page or confirming the channel.',
      patterns: {
        malformed: { label: 'malformed cursor', condition: 'The encoding is invalid.' },
        channel: {
          label: 'different channel',
          condition: 'The cursor belongs to another channel.',
        },
        tool: {
          label: 'different tool',
          condition: 'The cursor belongs to the list of owned playlists.',
        },
      },
    },
    authorizationFailure: {
      id: 'unit.handleListPlaylistItems.authorizationFailure',
      title: 'returns the original authorization failure',
      condition: 'Reading the active channel fails.',
      expectedResult: 'Returns the same failure result without fetching or confirming.',
    },
    pageFailure: {
      id: 'unit.handleListPlaylistItems.pageFailure',
      title: 'returns the original page failure',
      condition:
        'The requested playlist cannot be read and the page fetch returns PLAYLIST_UNAVAILABLE (3206).',
      expectedResult: 'Returns the same failure result without confirming.',
    },
    confirmationFailure: {
      id: 'unit.handleListPlaylistItems.confirmationFailure',
      title: 'withholds a fetched page when final confirmation fails',
      condition: 'The page was fetched successfully but the active connection changed.',
      expectedResult: 'Returns only the original failure result.',
      patterns: {
        changed: { label: 'channel switched', condition: 'Another channel is now selected.' },
        revoking: { label: 'revocation started', condition: 'Disconnection is in progress.' },
      },
    },
    cancelBeforeStart: {
      id: 'unit.handleListPlaylistItems.cancelBeforeStart',
      title: 'stops before authorization when already cancelled',
      condition: 'The request signal has been aborted before the handler starts.',
      expectedResult: 'Rejects with the exact abort reason without calling any dependency.',
    },
    cancelDuring: {
      id: 'unit.handleListPlaylistItems.cancelDuring',
      title: 'prioritizes cancellation at each asynchronous boundary',
      condition: 'The signal is aborted while an operation is returning a failure.',
      expectedResult: 'Rejects with the exact abort reason and skips all later operations.',
      patterns: {
        authorize: { label: 'authorization', condition: 'Authorization returns the failure.' },
        fetch: { label: 'page retrieval', condition: 'The page request returns the failure.' },
        confirm: {
          label: 'channel confirmation',
          condition: 'The final channel check returns the failure.',
        },
      },
    },
    unexpected: {
      id: 'unit.handleListPlaylistItems.unexpected',
      title: 'propagates an unexpected rejection',
      condition: 'The fetch operation rejects with a TypeError.',
      expectedResult: 'Rejects with the same exception without confirming the channel.',
    },
  },
} as const satisfies CaseSuite
