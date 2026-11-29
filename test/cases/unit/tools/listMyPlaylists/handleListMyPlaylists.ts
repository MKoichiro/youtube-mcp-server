import type { CaseSuite } from '#test/cases/types'

/** Trace authorization, page retrieval and final channel validation for owned playlist requests. */
export const handleListMyPlaylistsSuite = {
  testFile: 'test/unit/tools/listMyPlaylists/handleListMyPlaylists.test.ts',
  cases: {
    empty: {
      id: 'unit.handleListMyPlaylists.empty',
      title: 'confirms an empty final page using the default request size',
      condition: 'The first request omits the page size and the active channel has no playlists.',
      expectedResult:
        'Requests read access and fetches once with the active client, request signal and size 50, then confirms the channel and returns an empty page with a null cursor.',
    },
    continuation: {
      id: 'unit.handleListMyPlaylists.continuation',
      title: 'uses the public cursor to continue with the original request settings',
      condition:
        'A first page of size two supplies one row and a next page token. The client passes the returned cursor alone.',
      expectedResult:
        'Keeps the row, channel, size and token. Authorizes, fetches and confirms once per page. The final cursor is null.',
    },
    invalidCursor: {
      id: 'unit.handleListMyPlaylists.invalidCursor',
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
          condition: 'The cursor belongs to the playlist items tool.',
        },
      },
    },
    authorizationFailure: {
      id: 'unit.handleListMyPlaylists.authorizationFailure',
      title: 'returns the original authorization failure',
      condition: 'Reading the active channel fails.',
      expectedResult: 'Returns the same failure result without fetching or confirming.',
    },
    pageFailure: {
      id: 'unit.handleListMyPlaylists.pageFailure',
      title: 'returns the original page failure',
      condition: 'Fetching the page returns a network failure.',
      expectedResult: 'Returns the same failure result without confirming.',
    },
    confirmationFailure: {
      id: 'unit.handleListMyPlaylists.confirmationFailure',
      title: 'withholds a fetched page when final confirmation fails',
      condition: 'The page was fetched successfully but the active connection changed.',
      expectedResult: 'Returns only the original failure result.',
      patterns: {
        changed: { label: 'channel switched', condition: 'Another channel is now selected.' },
        revoking: { label: 'revocation started', condition: 'Disconnection is in progress.' },
      },
    },
    cancelBeforeStart: {
      id: 'unit.handleListMyPlaylists.cancelBeforeStart',
      title: 'stops before authorization when already cancelled',
      condition: 'The request signal has been aborted before the handler starts.',
      expectedResult: 'Rejects with the exact abort reason without calling any dependency.',
    },
    cancelDuring: {
      id: 'unit.handleListMyPlaylists.cancelDuring',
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
      id: 'unit.handleListMyPlaylists.unexpected',
      title: 'propagates an unexpected rejection',
      condition: 'The fetch operation rejects with a TypeError.',
      expectedResult: 'Rejects with the same exception without confirming the channel.',
    },
  },
} as const satisfies CaseSuite
