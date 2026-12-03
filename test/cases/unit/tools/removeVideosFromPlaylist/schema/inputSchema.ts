import type { CaseSuite } from '#test/cases/types'

/** Check the runtime and public input schemas for removing selected playlist entries. */
export const removeVideosFromPlaylistInputSchemaSuite = {
  testFile: 'test/unit/tools/removeVideosFromPlaylist/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.removeVideosFromPlaylistInputSchema.accepted',
      title: 'preserves playlist and entry IDs in input order',
      condition: 'The input contains a playlist string and one or more valid entry IDs.',
      expectedResult: 'Both schemas accept the input and runtime parsing preserves all values.',
      patterns: {
        one: { label: 'one entry', condition: 'A single item ID contains punctuation.' },
        playlistUrl: { label: 'playlist URL', condition: 'The destination is a playlist URL.' },
        emptyPlaylist: {
          label: 'empty playlist',
          condition: 'The handler will interpret an empty playlist string.',
        },
        originalPlaylist: {
          label: 'untrimmed playlist',
          condition: 'The playlist string has spaces at both ends.',
        },
        repeated: {
          label: 'nonadjacent duplicates',
          condition: 'The first ID appears again after a different ID.',
        },
        opaque: {
          label: 'opaque IDs',
          condition:
            'One ID includes internal whitespace, a Unicode character and symbols. Another is 256 characters long.',
        },
        beyondBatch: {
          label: 'over fifty IDs',
          condition: 'The caller selects 51 different entries.',
        },
      },
    },
    invalidShape: {
      id: 'unit.removeVideosFromPlaylistInputSchema.invalidShape',
      title: 'rejects invalid removal arguments',
      condition: 'The input violates the required object or property shape.',
      expectedResult: 'The public schema and runtime parsing both reject the arguments.',
      patterns: {
        missingPlaylist: {
          label: 'missing playlist',
          condition: 'The playlist property is absent.',
        },
        missingIds: { label: 'missing IDs', condition: 'The playlistItemIds property is absent.' },
        nullPlaylist: { label: 'null playlist', condition: 'The playlist is null.' },
        nullIds: { label: 'null IDs', condition: 'The playlistItemIds value is null.' },
        singleId: {
          label: 'single string',
          condition: 'The caller supplies a single ID as a string.',
        },
        emptyList: { label: 'empty array', condition: 'The array contains no entries.' },
        unknownKey: { label: 'unknown key', condition: 'The input has an extra property.' },
        nullInput: { label: 'null input', condition: 'The entire input is null.' },
        arrayInput: { label: 'array input', condition: 'The entire input is an array.' },
      },
    },
    invalidEntry: {
      id: 'unit.removeVideosFromPlaylistInputSchema.invalidEntry',
      title: 'rejects the whole request and identifies the invalid entry',
      condition: 'The second element in the array follows a valid ID.',
      expectedResult:
        'Both schemas reject the request. Runtime validation identifies the second element and explains the invalid value.',
      patterns: {
        empty: { label: 'empty ID', condition: 'The ID is an empty string.' },
        leadingSpace: { label: 'leading space', condition: 'The ID starts with a space.' },
        trailingNewline: { label: 'trailing newline', condition: 'The ID ends with a line break.' },
        unicodeSpace: {
          label: 'Unicode whitespace',
          condition: 'The ID starts with an ideographic space.',
        },
        comma: { label: 'comma', condition: 'Two IDs are joined by a comma in the same string.' },
        number: { label: 'numeric ID', condition: 'The element is a number.' },
        null: { label: 'null ID', condition: 'The element is null.' },
      },
    },
    parsedType: {
      id: 'unit.removeVideosFromPlaylistInputSchema.parsedType',
      title: 'exposes the playlist and entry IDs to the handler',
      condition: 'TypeScript checks the parsed removal input.',
      expectedResult:
        'The playlist is a required string and playlistItemIds is a required string array.',
    },
  },
} satisfies CaseSuite
