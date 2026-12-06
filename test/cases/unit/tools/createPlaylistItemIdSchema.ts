import type { CaseSuite } from '#test/cases/types'

/** Check the ID rules shared by tools that select individual playlist entries. */
export const createPlaylistItemIdSchemaSuite = {
  testFile: 'test/unit/tools/createPlaylistItemIdSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.createPlaylistItemIdSchema.accepted',
      title: 'preserves the entire playlist item ID',
      condition: 'The ID is a nonempty string with no commas or surrounding whitespace.',
      expectedResult:
        'The public schema accepts the ID and runtime validation returns the exact string.',
      patterns: {
        shortest: { label: 'one character', condition: 'The ID has one character.' },
        opaque: {
          label: 'opaque ID',
          condition:
            'The ID contains internal spaces, a line break, symbols and a Unicode character.',
        },
        long: { label: 'long ID', condition: 'The ID has 256 characters.' },
      },
    },
    malformed: {
      id: 'unit.createPlaylistItemIdSchema.malformed',
      title: 'rejects an empty ID or whitespace at either end',
      condition: 'The string is empty or has whitespace at a boundary.',
      expectedResult:
        'The public schema rejects the ID. Runtime validation reports the specific reason for the rejection.',
      patterns: {
        empty: { label: 'empty string', condition: 'The string has no characters.' },
        leading: {
          label: 'leading whitespace',
          condition: 'The ID begins with an ideographic space.',
        },
        trailing: { label: 'trailing whitespace', condition: 'The ID ends with a newline.' },
      },
    },
    nonString: {
      id: 'unit.createPlaylistItemIdSchema.nonString',
      title: 'requires one string for an entry ID',
      condition: 'An array contains one valid ID.',
      expectedResult: 'Both schemas reject the array and runtime validation reports a type error.',
    },
    comma: {
      id: 'unit.createPlaylistItemIdSchema.comma',
      title: 'reports the caller-provided guidance for comma-separated IDs',
      condition: 'One string contains two item IDs separated by a comma.',
      expectedResult:
        'Both schemas reject the string. Runtime validation returns the comma message supplied to the factory.',
      patterns: {
        move: { label: 'single move', condition: 'The move message requests one item ID.' },
        removal: {
          label: 'removal array element',
          condition: 'The removal message asks for separate array elements.',
        },
      },
    },
  },
} as const satisfies CaseSuite
