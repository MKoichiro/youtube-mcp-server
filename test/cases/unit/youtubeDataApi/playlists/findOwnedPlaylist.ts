import type { CaseSuite } from '#test/cases/types'

/** Check the validated row returned by the ownership search and when the search stops. */
export const findOwnedPlaylistSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/findOwnedPlaylist.test.ts',
  cases: {
    match: {
      id: 'unit.findOwnedPlaylist.match',
      title: 'returns the matching row with its item count',
      condition:
        'A longer ID shares the target prefix. The second page contains the exact ID and another token.',
      expectedResult:
        'Returns the matching row with its original count after requesting only the first and second pages.',
      patterns: {
        zero: { label: 'empty playlist', condition: 'The matched playlist has zero items.' },
        populated: {
          label: 'populated playlist',
          condition: 'The matched playlist has seven items.',
        },
      },
    },
    missing: {
      id: 'unit.findOwnedPlaylist.missing',
      title: 'returns null at the end of the list',
      condition: 'An empty page has a continuation, and the second empty page has a null token.',
      expectedResult: 'Reads both pages in order and returns a successful null result.',
    },
    failure: {
      id: 'unit.findOwnedPlaylist.failure',
      title: 'returns a page failure unchanged',
      condition: 'The second page request fails with a network error.',
      expectedResult: 'Returns the original failure object after two requests.',
    },
    cycle: {
      id: 'unit.findOwnedPlaylist.cycle',
      title: 'stops on a repeated page token',
      condition:
        'The third page repeats the first continuation token and no page contains the target.',
      expectedResult: 'Returns error 3006 after three requests, before reading a page twice.',
    },
    cancelled: {
      id: 'unit.findOwnedPlaylist.cancelled',
      title: 'propagates cancellation even when the page contains a match',
      condition: 'The reader aborts the signal before returning a matching row with zero items.',
      expectedResult: 'Rejects with the original reason after one page request.',
    },
  },
} as const satisfies CaseSuite
