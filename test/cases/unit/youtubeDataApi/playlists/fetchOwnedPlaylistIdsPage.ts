import type { CaseSuite } from '#test/cases/types'

/** Verify the OAuth page used to find a playlist owned by the active channel. */
export const fetchOwnedPlaylistIdsPageSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/fetchOwnedPlaylistIdsPage.test.ts',
  cases: {
    request: {
      id: 'unit.fetchOwnedPlaylistIdsPage.request',
      title: 'sends one ID-only request for owned playlists and returns its page',
      condition: 'The selected OAuth client receives a valid page from YouTube.',
      expectedResult:
        'Requests at most 50 IDs with mine=true. Preserves the IDs and token from the response and omits extra item metadata.',
      patterns: {
        first: {
          label: 'first page',
          condition: 'No token is supplied and the page has a continuation.',
        },
        next: {
          label: 'continued page',
          condition:
            'The preceding page supplied an opaque token and the empty final page omits its next token.',
        },
        last: {
          label: 'explicit end',
          condition: 'A continued page contains IDs and the next token is null.',
        },
      },
    },
    countRequest: {
      id: 'unit.fetchOwnedPlaylistIdsPage.countRequest',
      title: 'reads each owned playlist ID and its item count in a single page request',
      condition: 'The caller requests item counts for the ownership search.',
      expectedResult:
        'Requests IDs and counts for up to 50 owned playlists with the selected OAuth client. Returns the ID, count and next token from the response.',
      patterns: {
        first: {
          label: 'zero on the first page',
          condition: 'An empty playlist appears on the first page, which has a continuation.',
        },
        next: {
          label: 'positive count on a continued page',
          condition:
            'The next request supplies the opaque token and receives a page with an explicit null next token.',
        },
      },
    },
    invalidCount: {
      id: 'unit.fetchOwnedPlaylistIdsPage.invalidCount',
      title: 'rejects the page when a requested item count is missing or invalid',
      condition: 'The second playlist in a successful response has unusable count data.',
      expectedResult:
        'Returns YOUTUBE_RESPONSE_INVALID (3006) with the invalid field path after one request.',
      patterns: {
        missingDetails: {
          label: 'missing content details',
          condition: 'The row omits contentDetails.',
        },
        nullDetails: {
          label: 'null content details',
          condition: 'The row has null contentDetails.',
        },
        missingCount: { label: 'missing count', condition: 'The details omit itemCount.' },
        nullCount: { label: 'null count', condition: 'The count is null.' },
        stringCount: {
          label: 'numeric string',
          condition: 'The count is a string containing a number.',
        },
        negative: { label: 'negative count', condition: 'The count is below zero.' },
        fractional: { label: 'fractional count', condition: 'The count is not an integer.' },
        unsafe: { label: 'unsafe integer', condition: 'The count exceeds the safe integer range.' },
      },
    },
    invalid: {
      id: 'unit.fetchOwnedPlaylistIdsPage.invalid',
      title: 'reports invalid page data with the field path',
      condition: 'The response is successful but the ownership page has an unusable field.',
      expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with the location of the issue.',
      patterns: {
        noItems: { label: 'missing items', condition: 'The response omits the items array.' },
        missingId: { label: 'missing ID', condition: 'A row after a valid item omits its ID.' },
        nullId: { label: 'null ID', condition: 'The item ID is null.' },
        invalidId: { label: 'malformed ID', condition: 'An item ID contains whitespace.' },
        emptyToken: { label: 'empty token', condition: 'The next token is an empty string.' },
        numericToken: { label: 'numeric token', condition: 'The next token is a number.' },
      },
    },
    tokenFailure: {
      id: 'unit.fetchOwnedPlaylistIdsPage.tokenFailure',
      title: 'keeps the rejected internal token error as the cause of an invalid upstream response',
      condition: 'YouTube rejects the token supplied by its preceding page.',
      expectedResult:
        'Returns 3006 with the original 2008 error as its cause and empty public parameters.',
    },
    otherFailure: {
      id: 'unit.fetchOwnedPlaylistIdsPage.otherFailure',
      title: 'preserves an unrelated request failure',
      condition: 'The upstream request returns a quota failure with HTTP status information.',
      expectedResult: 'Returns the original failure object, including its error and parameters.',
    },
    alreadyAborted: {
      id: 'unit.fetchOwnedPlaylistIdsPage.alreadyAborted',
      title: 'propagates cancellation before dispatch',
      condition: 'The given signal is already aborted.',
      expectedResult: 'Rejects with that same reason without sending a request.',
    },
    cancelled: {
      id: 'unit.fetchOwnedPlaylistIdsPage.cancelled',
      title: 'gives cancellation precedence when the request has just completed',
      condition: 'The caller cancels before the response is parsed or returned.',
      expectedResult: 'Rejects with the original reason regardless of the resolved result.',
      patterns: {
        success: {
          label: 'successful request',
          condition: 'The request resolves with a valid ownership page.',
        },
        failure: {
          label: 'invalid token error',
          condition: 'The request resolves with a token failure eligible for reclassification.',
        },
      },
    },
  },
} as const satisfies CaseSuite
