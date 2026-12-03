import type { CaseSuite } from '#test/cases/types'

/** Check complete membership lookups across pages and batches before removal. */
export const findPlaylistItemIdsInPlaylistSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist.test.ts',
  cases: {
    emptyInput: {
      id: 'unit.findPlaylistItemIdsInPlaylist.emptyInput',
      title: 'returns an empty set without a lookup',
      condition: 'The input contains no playlist item IDs.',
      expectedResult: 'Returns an empty set without calling the page reader.',
    },
    onePage: {
      id: 'unit.findPlaylistItemIdsInPlaylist.onePage',
      title: 'selects memberships for the target playlist',
      condition:
        'The 50 distinct IDs fit in one batch, and the response has no continuation token.',
      expectedResult: 'Returns exactly the matching IDs after one lookup.',
      patterns: {
        missing: { label: 'all missing', condition: 'The API returns no rows.' },
        elsewhere: {
          label: 'another playlist',
          condition: 'Every returned row belongs to a different playlist.',
        },
        mixed: {
          label: 'mixed memberships',
          condition:
            'Rows arrive out of input order, some IDs are absent, and one row belongs to another playlist.',
        },
      },
    },
    batches: {
      id: 'unit.findPlaylistItemIdsInPlaylist.batches',
      title: 'finishes every page in both batches',
      condition:
        'For 51 IDs the first batch contains an empty middle page. The single-ID second batch has a continuation even after its membership is known, using a token already consumed in the first batch.',
      expectedResult:
        'Reads the original IDs in batches of 50 and one in order, follows both tokens in the first batch and the reused token in the second using the same client and signal, and returns all matching IDs.',
    },
    repeatedId: {
      id: 'unit.findPlaylistItemIdsInPlaylist.repeatedId',
      title: 'rejects an ID repeated across pages of one batch',
      condition:
        'The second page contains an ID from the first page and has another token. A further batch is pending.',
      expectedResult: 'Returns error 3006 without partial membership data or any further lookup.',
      patterns: {
        targetTwice: {
          label: 'repeated target membership',
          condition: 'Both responses assign the ID to the target playlist.',
        },
        otherThenTarget: {
          label: 'other then target',
          condition:
            'The first response assigns the ID to a different playlist and the second to the target.',
        },
        targetThenOther: {
          label: 'target then other',
          condition:
            'The second response assigns a previously matching ID to a different playlist.',
        },
      },
    },
    tokenCycle: {
      id: 'unit.findPlaylistItemIdsInPlaylist.tokenCycle',
      title: 'detects a repeated token within a batch',
      condition:
        'The first page contains a match and the following empty pages still carry tokens. A further batch is pending.',
      expectedResult:
        'Returns 3006 without the earlier match or another request for the repeated token.',
      patterns: {
        immediate: { label: 'same token', condition: 'The second page repeats the first token.' },
        earlier: {
          label: 'older token',
          condition: 'A third page returns the first token after a different token was used.',
        },
      },
    },
    readFailure: {
      id: 'unit.findPlaylistItemIdsInPlaylist.readFailure',
      title: 'returns the original page failure without partial matches',
      condition: 'The lookup needs two batches, and a page request fails.',
      expectedResult:
        'Returns the original failure object with no partial set and makes no further request.',
      patterns: {
        firstBatch: {
          label: 'first batch fails',
          condition: 'The first lookup fails before any membership is known.',
        },
        finalBatch: {
          label: '51st ID lookup fails',
          condition: 'The first batch supplies a confirmed match before the second batch fails.',
        },
      },
    },
    preAborted: {
      id: 'unit.findPlaylistItemIdsInPlaylist.preAborted',
      title: 'honors cancellation before looking up memberships',
      condition: 'The signal is already aborted.',
      expectedResult: 'Rejects with the original reason and makes no lookup.',
    },
    cancelled: {
      id: 'unit.findPlaylistItemIdsInPlaylist.cancelled',
      title: 'honors cancellation when an awaited page resolves',
      condition:
        'The signal aborts before the lookup resumes, with an additional batch still pending.',
      expectedResult: 'Rejects with the original reason and never requests another page or batch.',
      patterns: {
        final: { label: 'final page', condition: 'The page completes the batch with a match.' },
        continuation: {
          label: 'page with a token',
          condition: 'The page has a match and another token.',
        },
        failure: {
          label: 'failed page',
          condition: 'The page request resolves to a network failure.',
        },
      },
    },
  },
} as const satisfies CaseSuite
