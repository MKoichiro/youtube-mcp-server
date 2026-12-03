import type { CaseSuite } from '#test/cases/types'

/** Check collection of all occurrences of one video across verified candidate pages. */
export const fetchPlaylistItemCandidatesSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/fetchPlaylistItemCandidates.test.ts',
  cases: {
    single: {
      id: 'unit.fetchPlaylistItemCandidates.single',
      title: 'uses the supplied final page without fetching it again',
      condition: 'The verified first page has no next token.',
      expectedResult:
        'Returns the supplied occurrences in response order after zero page requests.',
      patterns: {
        empty: { label: 'no occurrences', condition: 'The page contains no items.' },
        populated: {
          label: 'two occurrences',
          condition: 'The second item precedes the first in the playlist.',
        },
      },
    },
    pages: {
      id: 'unit.fetchPlaylistItemCandidates.pages',
      title: 'collects every occurrence through an empty intermediate page',
      condition:
        'The next pages contain 50 occurrences, an empty page with a token, then one final occurrence.',
      expectedResult:
        'Returns the supplied and subsequent rows in response order, preserving titles and positions. Each token triggers exactly one request with the original playlist, video, client, authentication and signal.',
      patterns: {
        key: {
          label: 'API key',
          condition: 'The supplied first page contains one occurrence and a next token.',
        },
        oauth: {
          label: 'OAuth',
          condition: 'The supplied first page is empty and has a next token.',
        },
      },
    },
    duplicates: {
      id: 'unit.fetchPlaylistItemCandidates.duplicates',
      title: 'rejects a repeated entry ID or position',
      condition:
        'Two occurrences share exactly one identifying field. The page containing the duplicate has another token.',
      expectedResult: 'Returns error 3006 without partial rows or an additional page request.',
      patterns: {
        firstId: {
          label: 'first page ID',
          condition: 'The supplied page repeats an entry ID at a different position.',
        },
        firstPosition: {
          label: 'first page position',
          condition: 'The supplied page has two IDs at one position.',
        },
        laterId: {
          label: 'later page ID',
          condition: 'Two rows within the second page share an ID.',
        },
        laterPosition: {
          label: 'later page position',
          condition: 'Two rows within the second page share a position.',
        },
        acrossId: {
          label: 'earlier ID',
          condition: 'After an empty intermediate page an ID from the first page reappears.',
        },
        acrossPosition: {
          label: 'earlier position',
          condition: 'After an empty intermediate page a position from the first page reappears.',
        },
      },
    },
    cycle: {
      id: 'unit.fetchPlaylistItemCandidates.cycle',
      title: 'stops before requesting a previously used token again',
      condition:
        'The first page contains a candidate, and a later empty page returns a repeated token.',
      expectedResult:
        'Returns error 3006 without any candidates after requesting each distinct token once.',
      patterns: {
        immediate: {
          label: 'immediate repetition',
          condition: 'The second page repeats its request token.',
        },
        earlier: { label: 'longer cycle', condition: 'The third page refers back to the second.' },
      },
    },
    failure: {
      id: 'unit.fetchPlaylistItemCandidates.failure',
      title: 'preserves the original continuation failure',
      condition: 'The first and second pages contain candidates and the third request fails.',
      expectedResult: 'Returns the same failure object after two continuation requests.',
    },
    alreadyAborted: {
      id: 'unit.fetchPlaylistItemCandidates.alreadyAborted',
      title: 'checks cancellation before processing the supplied page',
      condition: 'The original signal is already aborted.',
      expectedResult: 'Rejects with the same reason and requests no pages.',
      patterns: {
        final: { label: 'final page', condition: 'The supplied page has no next token.' },
        continued: { label: 'continued page', condition: 'The supplied page has a next token.' },
      },
    },
    cancelled: {
      id: 'unit.fetchPlaylistItemCandidates.cancelled',
      title: 'prioritizes cancellation when the continuation resolves',
      condition: 'The caller aborts before collection resumes from the awaited request.',
      expectedResult:
        'Rejects with the original cancellation reason after one continuation request.',
      patterns: {
        final: { label: 'final page', condition: 'The request returns the last matching row.' },
        continued: { label: 'continued page', condition: 'The page supplies a further token.' },
        failure: { label: 'failure', condition: 'The request resolves to a network failure.' },
      },
    },
  },
} as const satisfies CaseSuite
