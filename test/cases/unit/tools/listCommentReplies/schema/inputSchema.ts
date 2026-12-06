import type { CaseSuite } from '#test/cases/types'

/** Check the input contract for listing replies to one parent comment. */
export const listCommentRepliesInputSchemaSuite = {
  testFile: 'test/unit/tools/listCommentReplies/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listCommentRepliesInputSchema.accepted',
      title: 'preserves first page and continuation arguments',
      condition:
        'The input identifies the parent comment with an optional size or supplies a cursor alone.',
      expectedResult:
        'The public schema accepts the input and parsing preserves the supplied fields and values.',
      patterns: {
        parent: {
          label: 'parent comment ID',
          condition: 'Only a mixed-case parent comment ID containing punctuation is supplied.',
        },
        minimum: { label: 'minimum page size', condition: 'The first page size is one.' },
        maximum: { label: 'maximum page size', condition: 'The first page size is one hundred.' },
        cursor: { label: 'continuation', condition: 'Only a nonempty cursor is supplied.' },
        whitespaceCursor: {
          label: 'whitespace cursor',
          condition: 'The nonempty cursor consists of spaces, to be preserved for cursor decoding.',
        },
      },
    },
    rejected: {
      id: 'unit.listCommentRepliesInputSchema.rejected',
      title: 'rejects invalid reply listing arguments',
      condition: 'The arguments violate the documented input contract.',
      expectedResult: 'The public schema and runtime validation both reject the arguments.',
      patterns: {
        empty: {
          label: 'empty input',
          condition: 'Both the parent comment ID and the cursor are absent.',
        },
        onlySize: { label: 'only page size', condition: 'The input contains only a page size.' },
        mixed: {
          label: 'parent and cursor',
          condition: 'The continuation also supplies a parent comment ID.',
        },
        cursorWithSize: {
          label: 'cursor and size',
          condition: 'The continuation also supplies a page size.',
        },
        emptyParent: {
          label: 'empty parent ID',
          condition: 'The parent comment ID is an empty string.',
        },
        blankParent: {
          label: 'blank parent ID',
          condition: 'The parent comment ID consists of spaces.',
        },
        leadingSpace: {
          label: 'leading space',
          condition: 'The parent comment ID begins with a space.',
        },
        trailingSpace: {
          label: 'trailing space',
          condition: 'The parent comment ID ends with a space.',
        },
        internalSpace: {
          label: 'internal space',
          condition: 'The parent comment ID contains an internal space.',
        },
        tab: { label: 'tab in parent ID', condition: 'The parent comment ID contains a tab.' },
        nullParent: { label: 'null parent ID', condition: 'The parent comment ID is null.' },
        numberParent: {
          label: 'numeric parent ID',
          condition: 'The parent comment ID is a number.',
        },
        zero: { label: 'zero size', condition: 'The requested page size is zero.' },
        overLimit: {
          label: 'large size',
          condition: 'The requested page size exceeds one hundred.',
        },
        fraction: { label: 'fractional size', condition: 'The requested page size is fractional.' },
        stringSize: { label: 'string size', condition: 'The page size is a numeric string.' },
        nullSize: { label: 'null size', condition: 'The page size is null.' },
        emptyCursor: { label: 'empty cursor', condition: 'The cursor is an empty string.' },
        nullCursor: { label: 'null cursor', condition: 'The cursor is null.' },
        numberCursor: { label: 'numeric cursor', condition: 'The cursor is a number.' },
        firstPageOrder: {
          label: 'first page order',
          condition: 'A first page supplies the order field used for comment threads.',
        },
        continuationOrder: {
          label: 'continuation order',
          condition: 'A continuation supplies the order field used for comment threads.',
        },
        unknownFirstPage: {
          label: 'unknown first page key',
          condition: 'A first page contains an unexpected property.',
        },
        unknownContinuation: {
          label: 'unknown continuation key',
          condition: 'A continuation contains an unexpected property.',
        },
        nullInput: { label: 'null input', condition: 'The entire input is null.' },
        arrayInput: { label: 'array input', condition: 'The entire input is an array.' },
      },
    },
    explicitUndefined: {
      id: 'unit.listCommentRepliesInputSchema.explicitUndefined',
      title: 'rejects explicitly undefined optional fields',
      condition: 'JavaScript supplies an optional property with the value undefined.',
      expectedResult: 'Runtime validation rejects the arguments.',
      patterns: {
        pageSize: {
          label: 'undefined size',
          condition: 'The first page explicitly sets pageSize to undefined.',
        },
        cursor: {
          label: 'undefined cursor',
          condition: 'The first page explicitly sets cursor to undefined.',
        },
        parent: {
          label: 'undefined parent ID',
          condition: 'The continuation explicitly sets parentCommentId to undefined.',
        },
        continuationSize: {
          label: 'undefined continuation size',
          condition: 'The continuation explicitly sets pageSize to undefined.',
        },
      },
    },
    publicFields: {
      id: 'unit.listCommentRepliesInputSchema.publicFields',
      title: 'describes the parent ID, continuation cursor and first page size',
      condition: 'An MCP client inspects the public input schema.',
      expectedResult:
        'The schema identifies the parent and cursor sources and describes the shared default of twenty while leaving pageSize unset.',
    },
    parsedType: {
      id: 'unit.listCommentRepliesInputSchema.parsedType',
      title: 'preserves both argument forms in the handler type',
      condition: 'TypeScript checks the parsed type and the handler input type.',
      expectedResult:
        'Both types accept first pages and continuations and exclude mixed or explicitly undefined fields.',
    },
  },
} satisfies CaseSuite
