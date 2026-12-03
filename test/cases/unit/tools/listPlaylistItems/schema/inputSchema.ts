import type { CaseSuite } from '#test/cases/types'

/** Check the input format and parsed type for listing playlist items. */
export const listPlaylistItemsInputSchemaSuite = {
  testFile: 'test/unit/tools/listPlaylistItems/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listPlaylistItemsInputSchema.accepted',
      title: 'preserves valid page, search and continuation arguments',
      condition: 'The arguments describe a first page, filtered search or continuation.',
      expectedResult:
        'The public schema accepts the arguments and parsing returns every supplied key and value unchanged.',
      patterns: {
        id: { label: 'playlist ID', condition: 'The first call supplies a playlist ID.' },
        url: { label: 'playlist URL', condition: 'The first call supplies a playlist URL.' },
        emptyPlaylist: {
          label: 'empty playlist',
          condition: 'The playlist string is empty. Its content is checked later.',
        },
        minimum: { label: 'minimum size', condition: 'The first page size is one.' },
        maximum: { label: 'maximum size', condition: 'The first page size is fifty.' },
        cursor: { label: 'continuation', condition: 'A continuation supplies only a cursor.' },
        matchMinimum: {
          label: 'one search input',
          condition: 'The search contains one empty string for video normalization to classify.',
        },
        matchMaximum: {
          label: 'ten search inputs',
          condition: 'The search contains ten strings, including repeated video references.',
        },
        emptyCursor: {
          label: 'empty cursor',
          condition: 'The cursor string is empty. Its content is checked later.',
        },
      },
    },
    rejected: {
      id: 'unit.listPlaylistItemsInputSchema.rejected',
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
        empty: { label: 'empty input', condition: 'The first call omits the playlist.' },
        onlySize: { label: 'only size', condition: 'The page size is present without a playlist.' },
        emptyMatch: { label: 'empty search', condition: 'The match array contains no references.' },
        longMatch: {
          label: 'eleven search inputs',
          condition: 'The match array contains eleven strings.',
        },
        nullMatch: { label: 'null search', condition: 'The match value is null.' },
        nonStringMatch: {
          label: 'non-string search input',
          condition: 'A match array contains a number alongside a string.',
        },
        matchOnly: {
          label: 'search without playlist',
          condition: 'Only the match array is supplied.',
        },
        matchWithSize: {
          label: 'search with page size',
          condition: 'A search contains both a match array and a page size.',
        },
        matchWithCursor: {
          label: 'cursor and search',
          condition: 'A continuation also supplies a match array.',
        },
        matchWithPlaylistAndCursor: {
          label: 'search and cursor',
          condition: 'A playlist and match are supplied with a continuation cursor.',
        },
        nullPlaylist: { label: 'null playlist', condition: 'The playlist value is null.' },
        playlistWithCursor: {
          label: 'playlist with cursor',
          condition: 'A continuation also supplies a playlist.',
        },
        all: {
          label: 'all three keys',
          condition: 'A continuation also supplies both first-page arguments.',
        },
      },
    },
    explicitUndefined: {
      id: 'unit.listPlaylistItemsInputSchema.explicitUndefined',
      title: 'rejects explicitly undefined optional fields',
      condition: 'JavaScript supplies an optional property with the value undefined.',
      expectedResult: 'Runtime validation rejects the supplied property.',
      patterns: {
        pageSize: {
          label: 'undefined size',
          condition: 'The page size key is present with an undefined value.',
        },
        match: {
          label: 'undefined match',
          condition: 'A playlist request explicitly supplies an undefined match.',
        },
        cursor: {
          label: 'undefined cursor',
          condition: 'The cursor key is present with an undefined value.',
        },
        playlist: {
          label: 'undefined playlist',
          condition: 'The cursor is valid but the playlist property is explicitly undefined.',
        },
      },
    },
    parsedType: {
      id: 'unit.listPlaylistItemsInputSchema.parsedType',
      title: 'distinguishes page, search and continuation arguments in the handler type',
      condition: 'TypeScript checks the inferred result and the handler input type.',
      expectedResult:
        'The parsed and handler types allow all three forms and exclude mixed or explicitly undefined arguments. The page-only input type excludes searches.',
    },
  },
} satisfies CaseSuite
