import type { CaseSuite } from '#test/cases/types'

/** Check how a move identifies one entry and supplies its one-based destination. */
export const movePlaylistItemInputSchemaSuite = {
  testFile: 'test/unit/tools/movePlaylistItem/schema/inputSchema.test.ts',
  cases: {
    publicShape: {
      id: 'unit.movePlaylistItemInputSchema.publicShape',
      title: 'advertises all three required inputs and the safe position range',
      condition: 'A client inspects the published JSON Schema.',
      expectedResult:
        'The schema requires exactly the playlist, item ID, and integer position from one through the largest safe integer. Extra keys are forbidden.',
    },
    accepted: {
      id: 'unit.movePlaylistItemInputSchema.accepted',
      title: 'passes the exact playlist, entry and destination to the handler',
      condition: 'The caller supplies two strings and a positive safe integer.',
      expectedResult: 'Both schemas accept the arguments. Parsing preserves all three values.',
      patterns: {
        first: { label: 'first position', condition: 'The move targets position one.' },
        playlistUrl: { label: 'playlist URL', condition: 'The playlist is a supported URL.' },
        emptyPlaylist: {
          label: 'empty playlist',
          condition: 'The handler will validate an empty playlist reference.',
        },
        paddedPlaylist: {
          label: 'padded playlist',
          condition: 'The raw playlist string begins and ends with a space.',
        },
        opaqueId: {
          label: 'opaque ID',
          condition: 'The entry ID contains internal whitespace, a Unicode character and symbols.',
        },
        safeMaximum: {
          label: 'largest safe integer',
          condition:
            'The requested position is the largest safe integer, and the item count is unknown.',
        },
      },
    },
    invalid: {
      id: 'unit.movePlaylistItemInputSchema.invalid',
      title: 'rejects a malformed move request',
      condition: 'The arguments violate the required shape, field types or position bounds.',
      expectedResult: 'The public schema and runtime validation both reject the arguments.',
      patterns: {
        missingPlaylist: { label: 'missing playlist', condition: 'The playlist key is absent.' },
        missingId: { label: 'missing ID', condition: 'The entry ID key is absent.' },
        missingPosition: { label: 'missing position', condition: 'The position key is absent.' },
        extra: { label: 'unknown key', condition: 'The arguments also specify a video ID.' },
        nullInput: {
          label: 'null input',
          condition: 'The caller supplies null for the arguments.',
        },
        nullPlaylist: { label: 'null playlist', condition: 'The playlist value is null.' },
        arrayId: { label: 'array of IDs', condition: 'An array contains one entry ID.' },
        zero: { label: 'position zero', condition: 'The position is zero.' },
        negative: { label: 'negative position', condition: 'The position is a negative integer.' },
        fraction: {
          label: 'fractional position',
          condition: 'The position is a positive fraction.',
        },
        numericString: { label: 'string position', condition: 'A string holds a decimal digit.' },
        nullPosition: { label: 'null position', condition: 'The position is null.' },
        unsafe: {
          label: 'unsafe position',
          condition: 'The position exceeds the largest safe integer by one.',
        },
      },
    },
    comma: {
      id: 'unit.movePlaylistItemInputSchema.comma',
      title: 'directs the caller to supply one playlist item ID',
      condition: 'Two entry IDs are joined with a comma in playlistItemId.',
      expectedResult:
        'Both schemas reject the input. Runtime validation identifies playlistItemId and gives the guidance for a single entry.',
    },
    parsedType: {
      id: 'unit.movePlaylistItemInputSchema.parsedType',
      title: 'exposes the three required fields to the handler',
      condition: 'TypeScript checks the parsed move input.',
      expectedResult: 'The playlist and item ID are strings and the position is a number.',
    },
  },
} satisfies CaseSuite
