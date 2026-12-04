import type { CaseSuite } from '#test/cases/types'

/** Case definitions for one playlist row returned by a public channel listing. */
export const parseChannelPlaylistRowSuite = {
  testFile: 'test/unit/youtubeDataApi/playlists/parseChannelPlaylistRow.test.ts',
  cases: {
    visible: {
      id: 'unit.parseChannelPlaylistRow.visible',
      title: 'projects the fields of a public playlist',
      condition: 'The row has verified public visibility.',
      expectedResult: 'Returns exactly the three display keys with their values or null.',
      patterns: {
        complete: {
          label: 'all fields available',
          condition:
            'The ID has ASCII letters, a digit, a hyphen, and an underscore; the row also has unrelated data.',
        },
        empty: {
          label: 'empty title and zero count',
          condition: 'The title is an empty string and the numeric count is zero.',
        },
        omitted: {
          label: 'omitted display fields',
          condition: 'The row has only the status property.',
        },
        nullFields: {
          label: 'null ID, title, and count',
          condition: 'All three fields are explicitly null.',
        },
      },
    },
    malformed: {
      id: 'unit.parseChannelPlaylistRow.malformed',
      title: 'retains the other valid fields of a public playlist',
      condition: 'One displayed field or its parent is malformed.',
      expectedResult:
        'Returns null only for the affected key and keeps the valid ID, title, or count.',
      patterns: {
        emptyId: { label: 'empty ID', condition: 'The ID is an empty string.' },
        invalidId: { label: 'unsupported ID characters', condition: 'The ID contains a slash.' },
        numericId: { label: 'numeric ID', condition: 'The ID is a number instead of a string.' },
        missingTitle: { label: 'missing title', condition: 'The snippet object omits its title.' },
        numericTitle: { label: 'numeric title', condition: 'The title is a number.' },
        badSnippet: { label: 'non-object snippet', condition: 'The snippet is a string.' },
        missingCount: {
          label: 'missing count',
          condition: 'The content details object omits its item count.',
        },
        stringCount: {
          label: 'numeric string count',
          condition: 'The API gives a decimal string instead of a number.',
        },
        negativeCount: { label: 'negative count', condition: 'The item count is negative.' },
        fractionalCount: {
          label: 'fractional count',
          condition: 'The item count is not an integer.',
        },
        unsafeCount: {
          label: 'unsafe integer count',
          condition: 'The item count exceeds the safe integer range.',
        },
        badDetails: {
          label: 'non-object content details',
          condition: 'The content details are an array.',
        },
      },
    },
    undisclosed: {
      id: 'unit.parseChannelPlaylistRow.undisclosed',
      title: 'classifies visibility before reading display fields',
      condition: 'Every display field is observable when accessed.',
      expectedResult:
        'Returns just the classification and never reads the ID, snippet, or content details.',
      patterns: {
        private: { label: 'private playlist', condition: 'The visibility is private.' },
        unlisted: { label: 'unlisted playlist', condition: 'The visibility is unlisted.' },
        unrecognized: {
          label: 'unrecognized visibility',
          condition: 'The visibility is an unknown string.',
        },
      },
    },
    unverified: {
      id: 'unit.parseChannelPlaylistRow.unverified',
      title: 'identifies an unverified playlist without returning metadata',
      condition: 'The row, status, or privacy value is absent or malformed.',
      expectedResult: 'Returns only the unknownPrivacy classification.',
      patterns: {
        nullRow: { label: 'null row', condition: 'The item is null.' },
        arrayRow: { label: 'array in place of a row', condition: 'The item is an array.' },
        primitiveRow: { label: 'non-object row', condition: 'The item is a string.' },
        missingStatus: { label: 'missing status', condition: 'The item has an ID but no status.' },
        nullStatus: { label: 'null status', condition: 'The status is null.' },
        primitiveStatus: { label: 'non-object status', condition: 'The status is a string.' },
        missingPrivacy: {
          label: 'missing visibility',
          condition: 'The status object omits the privacy property.',
        },
        nullPrivacy: { label: 'null visibility', condition: 'The privacy property is null.' },
        numericPrivacy: {
          label: 'numeric visibility',
          condition: 'The privacy property is a number.',
        },
        uppercasePrivacy: {
          label: 'case-sensitive visibility',
          condition: 'The privacy property is the uppercase spelling of public.',
        },
      },
    },
  },
} as const satisfies CaseSuite
