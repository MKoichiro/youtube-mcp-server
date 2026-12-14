import type { CaseSuite } from '#test/cases/types'

/** Check the public search arguments before resolving conditions or decoding a cursor. */
export const searchYoutubeInputSchemaSuite = {
  testFile: 'test/unit/tools/searchYoutube/schema/inputSchema.test.ts',
  cases: {
    publicShape: {
      id: 'unit.searchYoutubeInputSchema.publicShape',
      title: 'publishes exactly the search and pagination fields',
      condition: 'An MCP client inspects the input schema.',
      expectedResult:
        'The object lists all 26 fields with their types, choices and bounds. Extra keys are forbidden and pageSize has no injected default.',
    },
    accepted: {
      id: 'unit.searchYoutubeInputSchema.accepted',
      title: 'preserves arguments for later checks',
      condition: 'The object has the form of a first page or a continuation.',
      expectedResult:
        'The public schema and Zod accept the input and parsing preserves its values.',
      patterns: {
        query: {
          label: 'query',
          condition: 'The query includes operators and surrounding spaces.',
        },
        order: { label: 'order alone', condition: 'Only date order is specified.' },
        single: { label: 'one type', condition: 'A single playlist type requests one result.' },
        multiple: {
          label: 'multiple types',
          condition: 'A request for fifty results repeats one of the three types.',
        },
        channel: {
          label: 'show channels',
          condition: 'Channel type and video count order are set.',
        },
        video: {
          label: 'video filters',
          condition: 'The input combines a handle, location, radius, timestamps and video filters.',
        },
        deferredFormats: {
          label: 'formats checked by YouTube',
          condition: 'The date and location are plain words and the radius is absent.',
        },
        empty: { label: 'empty input', condition: 'The resolver must detect an empty first page.' },
        sizeOnly: { label: 'size alone', condition: 'Only a page size reaches the resolver.' },
        emptyQuery: { label: 'empty query', condition: 'The resolver receives an empty query.' },
        blankQuery: { label: 'blank query', condition: 'The query contains only whitespace.' },
        conflict: {
          label: 'conflicting filters',
          condition: 'The resolver must detect a playlist search with a video caption filter.',
        },
        continuation: { label: 'cursor', condition: 'Only a previous cursor is supplied.' },
        emptyCursor: {
          label: 'empty cursor',
          condition: 'The cursor decoder must inspect an empty string.',
        },
      },
    },
    rejected: {
      id: 'unit.searchYoutubeInputSchema.rejected',
      title: 'rejects malformed search arguments',
      condition: 'The arguments violate the public input format.',
      expectedResult: 'The public schema and Zod both reject the input.',
      patterns: {
        scalar: { label: 'scalar type', condition: 'The types field is a single string.' },
        emptyTypes: { label: 'empty types', condition: 'The types array has no elements.' },
        unknownType: { label: 'unknown type', condition: 'One array entry is unsupported.' },
        unknownOrder: { label: 'unknown order', condition: 'The order is unsupported.' },
        unknownCaption: {
          label: 'unknown caption',
          condition: 'The caption filter is unsupported.',
        },
        booleanFilter: {
          label: 'boolean filter',
          condition: 'A boolean replaces the string true.',
        },
        numericChannel: { label: 'numeric channel', condition: 'The channel is a number.' },
        numericCategory: { label: 'numeric category', condition: 'The category ID is a number.' },
        numericRadius: { label: 'numeric radius', condition: 'The radius is a number.' },
        coordinates: { label: 'coordinate array', condition: 'The location is a pair of numbers.' },
        zero: { label: 'zero size', condition: 'The requested page size is zero.' },
        overLimit: { label: 'large size', condition: 'The requested page size is above fifty.' },
        fraction: { label: 'fractional size', condition: 'The page size is a fraction.' },
        stringSize: { label: 'string size', condition: 'The page size is a numeric string.' },
        nullQuery: { label: 'null query', condition: 'The query is null.' },
        nullCursor: { label: 'null cursor', condition: 'The cursor is null.' },
        numericCursor: { label: 'numeric cursor', condition: 'The cursor is a number.' },
        cursorQuery: { label: 'cursor with query', condition: 'A continuation repeats the query.' },
        cursorSize: {
          label: 'cursor with size',
          condition: 'A continuation supplies a page size.',
        },
        cursorFilter: {
          label: 'cursor with filter',
          condition: 'An empty cursor accompanies a filter.',
        },
        unknownContinuation: {
          label: 'unknown key',
          condition: 'A continuation adds an unknown key.',
        },
        nested: {
          label: 'nested filters',
          condition: 'A caption filter is inside another object.',
        },
        privateSearch: { label: 'private search', condition: 'The request specifies forMine.' },
        fixedPart: { label: 'API part', condition: 'The client selects the response part.' },
        rawToken: { label: 'API token', condition: 'The client supplies a raw page token.' },
        nullInput: { label: 'null input', condition: 'The entire input is null.' },
        arrayInput: { label: 'array input', condition: 'The entire input is an array.' },
      },
    },
    explicitUndefined: {
      id: 'unit.searchYoutubeInputSchema.explicitUndefined',
      title: 'rejects optional fields explicitly set to undefined',
      condition: 'A JavaScript caller sets an optional field to undefined.',
      expectedResult: 'Zod rejects the input.',
      patterns: {
        query: { label: 'query', condition: 'The query is undefined.' },
        size: { label: 'size', condition: 'The page size is undefined.' },
        cursor: { label: 'cursor', condition: 'The cursor is undefined.' },
        continuation: {
          label: 'continuation',
          condition: 'A continuation includes undefined types.',
        },
      },
    },
    parsedType: {
      id: 'unit.searchYoutubeInputSchema.parsedType',
      title: 'keeps first page and continuation types distinct',
      condition: 'TypeScript checks the schema output against the search input type.',
      expectedResult:
        'The types agree and exclude invalid choices, explicitly undefined options and first page fields mixed with a cursor.',
    },
  },
} satisfies CaseSuite
