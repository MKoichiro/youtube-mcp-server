import type { CaseSuite } from '#test/cases/types'

/** Check successful owned playlist pages. */
export const listMyPlaylistsOutputSchemaSuite = {
  testFile: 'test/unit/tools/listMyPlaylists/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listMyPlaylistsOutputSchema.accepted',
      title: 'preserves valid playlist pages',
      condition: 'The server returns a page that follows the output contract.',
      expectedResult:
        'The public schema accepts the page and parsing preserves every entry, value, and position.',
      patterns: {
        empty: { label: 'empty final page', condition: 'There are no playlists.' },
        continuation: {
          label: 'page with more playlists',
          condition: 'An empty playlist and a playlist with an unknown count share a page.',
        },
        unknown: {
          label: 'missing data',
          condition: 'All three fields of a returned playlist are null.',
        },
        sameTitle: {
          label: 'same title',
          condition: 'Two listings with the same title have different IDs and totals.',
        },
      },
    },
    rejected: {
      id: 'unit.listMyPlaylistsOutputSchema.rejected',
      title: 'rejects invalid playlist pages',
      condition: 'The server returns a page that violates the output contract.',
      expectedResult: 'The public schema and runtime validation both reject the page.',
      patterns: {
        missingArray: { label: 'missing list', condition: 'The page omits its array.' },
        nullArray: { label: 'null list', condition: 'The list is null.' },
        missingCursor: { label: 'missing cursor', condition: 'The page omits nextCursor.' },
        invalidCursor: { label: 'invalid cursor', condition: 'The cursor is a number.' },
        unknownPageKey: {
          label: 'extra page key',
          condition: 'The page contains an unknown property.',
        },
        nullRow: { label: 'null row', condition: 'A returned entry is null.' },
        unknownRowKey: {
          label: 'extra row key',
          condition: 'An entry contains an unknown property.',
        },
        missingId: { label: 'missing ID', condition: 'A playlist omits its ID.' },
        missingTitle: { label: 'missing title', condition: 'A playlist omits its title.' },
        missingCount: { label: 'missing count', condition: 'A playlist omits its item count.' },
        invalidId: { label: 'invalid ID', condition: 'A playlist has a numeric ID.' },
        invalidTitle: { label: 'invalid title', condition: 'A playlist has a boolean title.' },
        negativeCount: {
          label: 'negative count',
          condition: 'A playlist has a negative item count.',
        },
        fractionalCount: {
          label: 'fractional count',
          condition: 'A playlist has a fractional item count.',
        },
        stringCount: {
          label: 'string count',
          condition: 'A playlist has an item count encoded as a string.',
        },
        unsafeCount: {
          label: 'unsafe count',
          condition: 'The item count exceeds the safe integer range.',
        },
      },
    },
  },
} satisfies CaseSuite
