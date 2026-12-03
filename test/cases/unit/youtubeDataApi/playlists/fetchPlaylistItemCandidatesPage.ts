import type { CaseSuite } from '#test/cases/types'

/** Check filtering parameters, occurrence validation, upstream failures and cancellation for one candidate page. */
export const fetchPlaylistItemCandidatesPageSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/fetchPlaylistItemCandidatesPage.test.ts',
  cases: {
    request: {
      id: 'unit.fetchPlaylistItemCandidatesPage.request',
      title: 'reads one filtered page and preserves the order of matching occurrences',
      condition:
        'One video occurs three times, with nonempty, missing and null titles and positions ranging from zero to the largest convertible integer.',
      expectedResult:
        'Calls playlistItems.list once with the playlist and video IDs, a limit of 50, the candidate fields and the specified authentication. Returns four fields per row with one-based positions and the next token.',
      patterns: {
        keyFirst: {
          label: 'API key first page',
          condition: 'The first request omits the page token.',
        },
        oauthFirst: {
          label: 'OAuth first page',
          condition: 'The first request omits the page token.',
        },
        keyNext: {
          label: 'API key continuation',
          condition: 'The request uses the previous response token verbatim.',
        },
        oauthNext: {
          label: 'OAuth continuation',
          condition: 'The request uses the previous response token verbatim.',
        },
      },
    },
    empty: {
      id: 'unit.fetchPlaylistItemCandidatesPage.empty',
      title: 'returns an empty page with its continuation state',
      condition: 'The API returns an empty array of matching items.',
      expectedResult:
        'Returns no rows and the supplied continuation token or null without requesting another page.',
      patterns: {
        missingToken: { label: 'missing token', condition: 'The final page omits nextPageToken.' },
        nullToken: { label: 'null token', condition: 'The final page has a null token.' },
        nextToken: {
          label: 'continued page',
          condition: 'A nonempty token follows the empty page.',
        },
      },
    },
    invalidPage: {
      id: 'unit.fetchPlaylistItemCandidatesPage.invalidPage',
      title: 'rejects an invalid candidate page',
      condition: 'The API returns a malformed page.',
      expectedResult: 'Returns error 3006 with the affected field path.',
      patterns: {
        missingItems: { label: 'missing items', condition: 'The response omits its array.' },
        nullItems: { label: 'null items', condition: 'The items field is null.' },
        emptyToken: { label: 'empty token', condition: 'The page token is an empty string.' },
        numericToken: { label: 'numeric token', condition: 'The page token is a number.' },
      },
    },
    invalidRow: {
      id: 'unit.fetchPlaylistItemCandidatesPage.invalidRow',
      title: 'rejects a candidate page with a malformed second occurrence',
      condition: 'A valid first row is followed by a row with an invalid or missing field.',
      expectedResult:
        'Returns error 3006 with the field path in the second row and no partial result.',
      patterns: {
        missingId: { label: 'missing entry ID', condition: 'The row omits the entry ID.' },
        emptyId: { label: 'empty entry ID', condition: 'The entry ID is an empty string.' },
        missingSnippet: { label: 'missing snippet', condition: 'The row omits its snippet.' },
        missingPlaylist: {
          label: 'missing playlist ID',
          condition: 'The snippet omits the playlist ID.',
        },
        missingResource: {
          label: 'missing resource',
          condition: 'The snippet omits the resource.',
        },
        wrongKind: { label: 'different kind', condition: 'The resource identifies a channel.' },
        missingVideo: { label: 'missing video ID', condition: 'The resource omits the video ID.' },
        missingPosition: {
          label: 'missing position',
          condition: 'The snippet omits the position.',
        },
        negativePosition: { label: 'negative position', condition: 'The position is negative.' },
        fractionalPosition: {
          label: 'fractional position',
          condition: 'The position is fractional.',
        },
        unsafePosition: {
          label: 'unsafe one-based position',
          condition: 'Adding one to the position would exceed the largest safe integer.',
        },
        invalidTitle: { label: 'numeric title', condition: 'The supplied title is numeric.' },
      },
    },
    mismatch: {
      id: 'unit.fetchPlaylistItemCandidatesPage.mismatch',
      title: 'rejects a row that fails the search condition',
      condition: 'The second row is well formed but identifies a different resource.',
      expectedResult: 'Returns error 3006 without exposing even the matching first row.',
      patterns: {
        playlist: {
          label: 'different playlist',
          condition: 'The playlist ID differs from the requested ID.',
        },
        video: {
          label: 'different video',
          condition: 'The video ID differs from the requested ID.',
        },
      },
    },
    tokenFailure: {
      id: 'unit.fetchPlaylistItemCandidatesPage.tokenFailure',
      title: 'reports a rejected upstream page token as an invalid API response',
      condition: 'The API returns HTTP 400 with invalidPageToken on a continuation.',
      expectedResult: 'Returns 3006 with the original 2008 error as its cause after one request.',
    },
    otherFailure: {
      id: 'unit.fetchPlaylistItemCandidatesPage.otherFailure',
      title: 'preserves an access denial for the caller',
      condition: 'The first page is inaccessible with the API key.',
      expectedResult: 'Returns the original failure after a single request.',
    },
    alreadyAborted: {
      id: 'unit.fetchPlaylistItemCandidatesPage.alreadyAborted',
      title: 'honors cancellation before requesting candidates',
      condition: 'The caller supplies an aborted signal.',
      expectedResult: 'Rejects with the same reason before calling the shared request or the SDK.',
    },
    cancelled: {
      id: 'unit.fetchPlaylistItemCandidatesPage.cancelled',
      title: 'honors cancellation while awaiting the shared request',
      condition: 'The caller cancels as the shared request resolves.',
      expectedResult: 'Rejects with the same reason after one request.',
      patterns: {
        success: {
          label: 'successful response',
          condition: 'The request returned a valid empty page.',
        },
        failure: {
          label: 'failed response',
          condition: 'The request returned an invalid cursor error.',
        },
      },
    },
  },
} as const satisfies CaseSuite
