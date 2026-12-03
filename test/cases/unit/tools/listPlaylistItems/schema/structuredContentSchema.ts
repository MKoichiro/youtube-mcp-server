import type { CaseSuite } from '#test/cases/types'

/** Check successful playlist item pages. */
export const listPlaylistItemsOutputSchemaSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/schema/structuredContentSchema.test.ts',
  cases: {
    rowContracts: {
      id: 'unit.listPlaylistItemsOutputSchema.rowContracts',
      title: 'exposes the row fields for regular playlists and Liked videos',
      condition: 'A regular page contains a four-field row and a Liked page a two-field row.',
      expectedResult:
        'Each schema accepts only its own row shape. Its TypeScript type requires each field and permits null values.',
    },
    accepted: {
      id: 'unit.listPlaylistItemsOutputSchema.accepted',
      title: 'preserves valid playlist item pages',
      condition: 'The server returns a page that follows the output contract.',
      expectedResult:
        'The public schema accepts the page and parsing preserves every entry, value, and position.',
      patterns: {
        empty: {
          label: 'empty final page',
          condition: 'The list is empty but still has a playlist ID.',
        },
        continuation: {
          label: 'repeated entry',
          condition:
            'A page contains two occurrences of a video with distinct entry IDs and positions.',
        },
        missing: {
          label: 'partial and unknown data',
          condition: 'Individual values and all four fields can be null without omitting any key.',
        },
      },
    },
    rejected: {
      id: 'unit.listPlaylistItemsOutputSchema.rejected',
      title: 'rejects invalid playlist item pages',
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
        missingPlaylistId: {
          label: 'missing playlist ID',
          condition: 'The page omits the playlist ID.',
        },
        nullPlaylistId: {
          label: 'null playlist ID',
          condition: 'The page has a null playlist ID.',
        },
        missingVideoId: { label: 'missing video ID', condition: 'An entry omits the video ID.' },
        missingTitle: { label: 'missing title', condition: 'An entry omits the title.' },
        missingItemId: { label: 'missing entry ID', condition: 'An entry omits playlistItemId.' },
        missingPosition: {
          label: 'missing position',
          condition: 'An entry omits playlistPosition.',
        },
        emptyItemId: { label: 'empty entry ID', condition: 'An entry ID is an empty string.' },
        invalidItemId: { label: 'numeric entry ID', condition: 'An entry ID is a number.' },
        zeroPosition: { label: 'zero position', condition: 'An entry reports position zero.' },
        fractionalPosition: {
          label: 'fractional position',
          condition: 'An entry reports position 1.5.',
        },
        stringPosition: {
          label: 'string position',
          condition: 'An entry reports its position as a string.',
        },
        invalidVideoId: {
          label: 'invalid video ID',
          condition: 'An entry has a numeric video ID.',
        },
        invalidTitle: { label: 'invalid title', condition: 'An entry has a boolean title.' },
      },
    },
  },
} satisfies CaseSuite
