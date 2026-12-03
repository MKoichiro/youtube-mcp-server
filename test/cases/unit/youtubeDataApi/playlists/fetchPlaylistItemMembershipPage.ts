import type { CaseSuite } from '#test/cases/types'

/** Check one page of playlist item membership lookups, request failures and cancellation. */
export const fetchPlaylistItemMembershipPageSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/fetchPlaylistItemMembershipPage.test.ts',
  cases: {
    request: {
      id: 'unit.fetchPlaylistItemMembershipPage.request',
      title: 'requests the memberships for one batch',
      condition:
        'The selected OAuth client reads a single batch at one of the supported size limits.',
      expectedResult:
        'The SDK receives every original ID, snippet fields and a limit of 50. The response contains only returned memberships in API order and the next token.',
      patterns: {
        one: {
          label: 'one ID',
          condition: 'The first page is requested for an opaque, punctuation-bearing ID.',
        },
        fifty: {
          label: '50 IDs',
          condition:
            'A continuation for 50 IDs returns two in reverse request order from different playlists.',
        },
      },
    },
    batchSize: {
      id: 'unit.fetchPlaylistItemMembershipPage.batchSize',
      title: 'rejects an invalid batch size before dispatch',
      condition: 'The caller supplies a batch outside the inclusive range of one to 50.',
      expectedResult: 'Rejects with RangeError and makes no request.',
      patterns: {
        empty: { label: 'zero IDs', condition: 'The batch is empty.' },
        tooMany: { label: '51 IDs', condition: 'The batch contains 51 distinct IDs.' },
      },
    },
    emptyPage: {
      id: 'unit.fetchPlaylistItemMembershipPage.emptyPage',
      title: 'preserves the continuation state of an empty page',
      condition: 'The response contains no returned memberships.',
      expectedResult:
        'Returns an empty page with its original continuation state after one request.',
      patterns: {
        omitted: { label: 'no token', condition: 'The response omits nextPageToken.' },
        nullToken: {
          label: 'null token',
          condition: 'The response explicitly contains a null token.',
        },
        continuation: { label: 'next token', condition: 'The response includes a nonempty token.' },
      },
    },
    invalidPage: {
      id: 'unit.fetchPlaylistItemMembershipPage.invalidPage',
      title: 'rejects a malformed membership page',
      condition: 'The response structure or continuation token is malformed.',
      expectedResult: 'Returns 3006 with the invalid field path and no partial data.',
      patterns: {
        missingItems: { label: 'missing items', condition: 'The items field is absent.' },
        nullItems: { label: 'null items', condition: 'The items field is null.' },
        emptyToken: { label: 'empty token', condition: 'The next token is empty.' },
        tokenType: { label: 'numeric token', condition: 'The next token is numeric.' },
      },
    },
    invalidRow: {
      id: 'unit.fetchPlaylistItemMembershipPage.invalidRow',
      title: 'rejects a malformed membership row',
      condition: 'A valid membership precedes a malformed second row.',
      expectedResult:
        'Returns 3006 and the affected second-row field path without returning the valid row.',
      patterns: {
        missingId: { label: 'missing item ID', condition: 'The row has no item ID.' },
        emptyId: { label: 'empty item ID', condition: 'The item ID is empty.' },
        numericId: { label: 'numeric item ID', condition: 'The item ID is a number.' },
        missingSnippet: { label: 'missing snippet', condition: 'The row has no snippet.' },
        missingPlaylist: {
          label: 'missing playlist ID',
          condition: 'The snippet omits the containing playlist ID.',
        },
        nullPlaylist: {
          label: 'null playlist ID',
          condition: 'The containing playlist ID is null.',
        },
        invalidPlaylist: {
          label: 'invalid playlist ID',
          condition: 'The containing playlist ID includes a slash.',
        },
      },
    },
    unexpectedItem: {
      id: 'unit.fetchPlaylistItemMembershipPage.unexpectedItem',
      title: 'rejects rows that cannot be matched once to the requested batch',
      condition: 'The first membership is valid and the second has a well-formed ID.',
      expectedResult: 'Returns 3006 without exposing the IDs or partial results.',
      patterns: {
        outsideBatch: {
          label: 'ID outside the batch',
          condition: 'The second ID was not requested in this batch.',
        },
        repeated: {
          label: 'repeated ID',
          condition: 'The second row reports a different playlist for an ID already seen.',
        },
      },
    },
    invalidToken: {
      id: 'unit.fetchPlaylistItemMembershipPage.invalidToken',
      title: 'classifies a rejected internal token as an invalid upstream response',
      condition:
        'YouTube rejects the supplied continuation token with HTTP 400 and invalidPageToken.',
      expectedResult:
        "Returns 3006 with the shared request's error 2008 as its cause after one SDK call.",
    },
    readFailure: {
      id: 'unit.fetchPlaylistItemMembershipPage.readFailure',
      title: 'preserves a membership request failure',
      condition: 'The shared request returns a network failure on a continuation.',
      expectedResult: 'Returns the original failure object after one request.',
    },
    preAborted: {
      id: 'unit.fetchPlaylistItemMembershipPage.preAborted',
      title: 'honors cancellation before reading memberships',
      condition: 'The signal is already aborted before the first page.',
      expectedResult: 'Rejects with the original reason and makes no request.',
    },
    cancelled: {
      id: 'unit.fetchPlaylistItemMembershipPage.cancelled',
      title: 'honors cancellation as the membership request completes',
      condition: 'The caller cancels before the resolved request resumes.',
      expectedResult: 'Rejects with the original cancellation reason after one request.',
      patterns: {
        success: {
          label: 'valid response',
          condition: 'The shared request resolves to a valid membership.',
        },
        failure: {
          label: 'failed request',
          condition: 'The shared request resolves to an invalid cursor error.',
        },
      },
    },
  },
} as const satisfies CaseSuite
