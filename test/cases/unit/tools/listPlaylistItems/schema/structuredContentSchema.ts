import type { CaseSuite } from '#test/cases/types'

/** Check successful playlist item pages. */
export const listPlaylistItemsOutputSchemaSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/schema/structuredContentSchema.test.ts',
  cases: {
    sharedSchema: {
      id: 'unit.listPlaylistItemsOutputSchema.sharedSchema',
      title: 'exports the shared playlist items page output schema and type',
      condition: 'The tool and pagination modules expose their schema and type.',
      expectedResult: 'Both names refer to the same schema object and the same TypeScript type.',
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
          condition: 'A continuation page contains the same entry in more than one position.',
        },
        missing: {
          label: 'partial and unknown data',
          condition: 'Entries have only the ID, only the title, or neither value.',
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
        invalidVideoId: {
          label: 'invalid video ID',
          condition: 'An entry has a numeric video ID.',
        },
        invalidTitle: { label: 'invalid title', condition: 'An entry has a boolean title.' },
      },
    },
  },
} satisfies CaseSuite
