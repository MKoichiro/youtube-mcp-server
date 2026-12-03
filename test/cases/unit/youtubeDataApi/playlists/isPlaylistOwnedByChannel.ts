import type { CaseSuite } from '#test/cases/types'

/** Check membership in the selected channel's list of user-created playlists. */
export const isPlaylistOwnedByChannelSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/isPlaylistOwnedByChannel.test.ts',
  cases: {
    firstPage: {
      id: 'unit.isPlaylistOwnedByChannel.firstPage',
      title: 'stops at a first-page match',
      condition: 'The first page contains the target and a continuation token.',
      expectedResult:
        'Returns true after requesting only the first page with the original client and signal.',
    },
    laterPage: {
      id: 'unit.isPlaylistOwnedByChannel.laterPage',
      title: 'finds an exact match beyond an empty page',
      condition:
        'A longer ID shares the target prefix. The middle page is empty and the third page contains the target.',
      expectedResult:
        'Requests the three pages in order with the original client and signal and returns true.',
    },
    missing: {
      id: 'unit.isPlaylistOwnedByChannel.missing',
      title: 'returns false after the final page without a match',
      condition: 'Neither of the two pages contains the target.',
      expectedResult: 'Reads both pages and returns false without making another request.',
      patterns: {
        omitted: { label: 'omitted token', condition: 'The last page omits its token.' },
        explicit: { label: 'null token', condition: 'The last page has a null token.' },
      },
    },
    cycle: {
      id: 'unit.isPlaylistOwnedByChannel.cycle',
      title: 'detects a repeated continuation token',
      condition: 'No page contains the target.',
      expectedResult: 'Returns error 3006 before requesting a page twice.',
      patterns: {
        immediate: {
          label: 'same token',
          condition: 'Two consecutive pages return the same token.',
        },
        earlier: { label: 'earlier token', condition: 'The third page repeats the first token.' },
      },
    },
    pageFailure: {
      id: 'unit.isPlaylistOwnedByChannel.pageFailure',
      title: 'preserves a failed page request',
      condition: 'The first page has a continuation token and the next request fails.',
      expectedResult: 'Returns the original failure after exactly two calls.',
    },
    alreadyAborted: {
      id: 'unit.isPlaylistOwnedByChannel.alreadyAborted',
      title: 'honors cancellation before starting the search',
      condition: 'The caller supplies an aborted signal.',
      expectedResult: 'Rejects with the original reason and requests zero pages.',
    },
    cancelledPage: {
      id: 'unit.isPlaylistOwnedByChannel.cancelledPage',
      title: 'gives cancellation precedence over the page result',
      condition: 'The signal is aborted as the first page request completes.',
      expectedResult: 'Rejects with the original reason after one call.',
      patterns: {
        match: { label: 'match', condition: 'The request resolves with a matching page.' },
        failure: { label: 'failure', condition: 'The request resolves with a network failure.' },
      },
    },
  },
} as const satisfies CaseSuite
