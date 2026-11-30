import type { CaseSuite } from '#test/cases/types'

/** Check playlist addition arguments at the public JSON Schema and parsed input boundaries. */
export const addVideosToPlaylistInputSchemaSuite = {
  testFile: 'test/unit/tools/addVideosToPlaylist/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.addVideosToPlaylistInputSchema.accepted',
      title: 'preserves the destination and every video reference in input order',
      condition: 'The caller supplies a string destination and one to ten string references.',
      expectedResult: 'Both schemas accept the input and parsing preserves every original value.',
      patterns: {
        one: { label: 'one reference', condition: 'The videos array contains one video ID.' },
        ten: { label: 'ten references', condition: 'The same video appears ten times.' },
        originalValues: {
          label: 'original strings and order',
          condition:
            'A padded playlist URL accompanies a mixture of IDs, a URL, empty and malformed strings, and a repeated ID.',
        },
        emptyDestination: {
          label: 'empty destination',
          condition: 'The destination string is empty and will be interpreted by the handler.',
        },
      },
    },
    rejected: {
      id: 'unit.addVideosToPlaylistInputSchema.rejected',
      title: 'rejects invalid playlist addition arguments',
      condition: 'The input violates the object shape, array size, or required value types.',
      expectedResult: 'The public JSON Schema and runtime validation both reject the input.',
      patterns: {
        missingPlaylist: { label: 'missing playlist', condition: 'The playlist key is absent.' },
        missingVideos: { label: 'missing videos', condition: 'The videos key is absent.' },
        nullPlaylist: { label: 'null playlist', condition: 'The destination is null.' },
        numberPlaylist: { label: 'numeric playlist', condition: 'The destination is a number.' },
        nullVideos: { label: 'null videos', condition: 'The videos value is null.' },
        singleString: { label: 'single string', condition: 'The videos value is a string.' },
        emptyArray: { label: 'empty array', condition: 'The videos array has no elements.' },
        eleven: { label: 'eleven references', condition: 'The same video appears eleven times.' },
        nullElement: { label: 'null element', condition: 'A null element follows a valid video.' },
        numberElement: { label: 'numeric element', condition: 'A video reference is a number.' },
        objectElement: { label: 'object element', condition: 'A video reference is an object.' },
        nestedArray: { label: 'nested array', condition: 'A video reference is an array.' },
        unknownKey: {
          label: 'unknown key',
          condition: 'A third property accompanies valid input.',
        },
        nullInput: { label: 'null input', condition: 'The entire input is null.' },
        arrayInput: { label: 'array input', condition: 'The entire input is an array.' },
      },
    },
    parsedType: {
      id: 'unit.addVideosToPlaylistInputSchema.parsedType',
      title: 'exposes the destination string and array of video strings to the handler',
      condition: 'TypeScript checks the parsed playlist addition input.',
      expectedResult:
        'The parsed type requires both playlist and videos with their declared types.',
    },
  },
} satisfies CaseSuite
