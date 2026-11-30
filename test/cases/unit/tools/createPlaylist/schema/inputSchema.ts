import type { CaseSuite } from '#test/cases/types'

/** Check creation arguments at the public JSON Schema and parsed input boundaries. */
export const createPlaylistInputSchemaSuite = {
  testFile: 'test/unit/tools/createPlaylist/schema/inputSchema.test.ts',
  cases: {
    defaultVisibility: {
      id: 'unit.createPlaylistInputSchema.defaultVisibility',
      title: 'applies private visibility while keeping an omitted description absent',
      condition: 'Only a title is supplied, including whitespace around the text.',
      expectedResult:
        'The public schema accepts the input and parsing preserves the title, adds private visibility, and returns no description key.',
    },
    advertisedDefault: {
      id: 'unit.createPlaylistInputSchema.advertisedDefault',
      title: 'advertises only the title as required and private as the visibility default',
      condition: 'The input schema is converted to the JSON Schema exposed to clients.',
      expectedResult: 'Only title is required and privacyStatus documents the private default.',
    },
    accepted: {
      id: 'unit.createPlaylistInputSchema.accepted',
      title: 'retains explicitly supplied creation arguments',
      condition: 'The caller supplies a valid title and one of the supported visibility values.',
      expectedResult:
        'Both schemas accept the input and parsing preserves all supplied values and keys.',
      patterns: {
        private: {
          label: 'private',
          condition: 'Private visibility is explicit without a description.',
        },
        unlisted: {
          label: 'unlisted',
          condition: 'An unlisted playlist supplies an empty description.',
        },
        public: {
          label: 'public',
          condition: 'A public playlist supplies a multiline description.',
        },
      },
    },
    rejected: {
      id: 'unit.createPlaylistInputSchema.rejected',
      title: 'rejects invalid playlist creation arguments',
      condition: 'The input contains a disallowed value or violates the object shape.',
      expectedResult: 'The public JSON Schema and runtime validation both reject the input.',
      patterns: {
        missingTitle: { label: 'missing title', condition: 'The title key is absent.' },
        emptyTitle: { label: 'empty title', condition: 'The title has no characters.' },
        blankTitle: {
          label: 'blank title',
          condition: 'The title contains only ASCII and full-width whitespace.',
        },
        nullTitle: { label: 'null title', condition: 'The title is null.' },
        numberTitle: { label: 'numeric title', condition: 'The title is a number.' },
        nullDescription: { label: 'null description', condition: 'The description is null.' },
        numberDescription: {
          label: 'numeric description',
          condition: 'The description is a number.',
        },
        nullVisibility: { label: 'null visibility', condition: 'The visibility is null.' },
        unknownVisibility: {
          label: 'unsupported visibility',
          condition: 'The visibility is outside the allowed choices.',
        },
        unknownKey: {
          label: 'unknown key',
          condition: 'An extra property accompanies a valid title.',
        },
        nullInput: { label: 'null input', condition: 'The entire input is null.' },
        arrayInput: { label: 'array input', condition: 'The entire input is an array.' },
      },
    },
    undefinedDescription: {
      id: 'unit.createPlaylistInputSchema.undefinedDescription',
      title: 'rejects an explicitly undefined description',
      condition: 'A JavaScript caller supplies the description key with the value undefined.',
      expectedResult: 'The runtime schema rejects the input.',
    },
    parsedType: {
      id: 'unit.createPlaylistInputSchema.parsedType',
      title: 'provides a required visibility to the handler',
      condition: 'TypeScript checks the parsed creation input.',
      expectedResult:
        'The result type includes a title, an optional description, and a required visibility.',
    },
  },
} satisfies CaseSuite
