import type { CaseSuite } from '#test/cases/types'

/** Check the input format and parsed type for listing owned playlists. */
export const listMyPlaylistsInputSchemaSuite = {
  testFile: 'test/unit/tools/listMyPlaylists/schema/inputSchema.test.ts',
  cases: {
    sharedSchema: {
      id: 'unit.listMyPlaylistsInputSchema.sharedSchema',
      title: 'exports the shared channel playlist page input schema and type',
      condition: 'The tool and pagination modules expose their schema and type.',
      expectedResult: 'Both names refer to the same schema object and the same TypeScript type.',
    },
    accepted: {
      id: 'unit.listMyPlaylistsInputSchema.accepted',
      title: 'preserves valid first and continuation arguments',
      condition: 'The arguments describe a first page or a continuation.',
      expectedResult:
        'The public schema accepts the arguments and parsing returns every supplied key and value unchanged.',
      patterns: {
        empty: {
          label: 'omitted size',
          condition: 'The first call supplies an empty argument object.',
        },
        minimum: { label: 'minimum size', condition: 'The first page size is one.' },
        maximum: { label: 'maximum size', condition: 'The first page size is fifty.' },
        cursor: { label: 'continuation', condition: 'A continuation supplies only a cursor.' },
        emptyCursor: {
          label: 'empty cursor',
          condition: 'The cursor string is empty. Its content is checked later.',
        },
      },
    },
    rejected: {
      id: 'unit.listMyPlaylistsInputSchema.rejected',
      title: 'rejects invalid page arguments',
      condition: 'The arguments violate the documented input contract.',
      expectedResult: 'The public schema and runtime validation both reject the arguments.',
      patterns: {
        zero: { label: 'zero size', condition: 'The requested page size is zero.' },
        overLimit: { label: 'large size', condition: 'The requested page size exceeds fifty.' },
        negative: { label: 'negative size', condition: 'The requested page size is negative.' },
        fraction: {
          label: 'fractional size',
          condition: 'The requested page size is not an integer.',
        },
        stringSize: { label: 'string size', condition: 'The requested page size is a string.' },
        nullSize: { label: 'null size', condition: 'The requested page size is null.' },
        nullCursor: { label: 'null cursor', condition: 'The cursor value is null.' },
        cursorWithSize: {
          label: 'cursor with size',
          condition: 'A continuation also supplies a page size.',
        },
        unknown: { label: 'unknown key', condition: 'An extra property is present.' },
        nullInput: { label: 'null input', condition: 'The entire input is null.' },
        arrayInput: { label: 'array input', condition: 'The entire input is an array.' },
        playlist: {
          label: 'playlist on my lists',
          condition: 'The owner listing attempts to select a playlist.',
        },
      },
    },
    explicitUndefined: {
      id: 'unit.listMyPlaylistsInputSchema.explicitUndefined',
      title: 'rejects explicitly undefined optional fields',
      condition: 'JavaScript supplies an optional property with the value undefined.',
      expectedResult: 'Runtime validation rejects the supplied property.',
      patterns: {
        pageSize: {
          label: 'undefined size',
          condition: 'The page size key is present with an undefined value.',
        },
        cursor: {
          label: 'undefined cursor',
          condition: 'The cursor key is present with an undefined value.',
        },
      },
    },
    parsedType: {
      id: 'unit.listMyPlaylistsInputSchema.parsedType',
      title: 'narrows the handler input to first-page or continuation arguments',
      condition: 'TypeScript checks the inferred result and the handler input type.',
      expectedResult:
        'Both types allow the valid alternatives and exclude mixed or explicitly undefined arguments.',
    },
  },
} satisfies CaseSuite
