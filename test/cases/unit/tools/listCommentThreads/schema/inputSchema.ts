import type { CaseSuite } from '#test/cases/types'

/** Check the input contract for listing parent comments on one video or channel. */
export const listCommentThreadsInputSchemaSuite = {
  testFile: 'test/unit/tools/listCommentThreads/schema/inputSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listCommentThreadsInputSchema.accepted',
      title: 'preserves valid first pages and continuations',
      condition:
        'The input supplies one target for a first page or a nonempty cursor for a continuation.',
      expectedResult:
        'The public schema accepts the input and Zod preserves exactly the supplied fields and values.',
      patterns: {
        video: { label: 'video ID', condition: 'The video ID is the only property.' },
        videoRelevance: {
          label: 'relevance order',
          condition: 'A video URL requests the smallest page in relevance order.',
        },
        videoTime: {
          label: 'video time order',
          condition: 'A video first page explicitly requests time order.',
        },
        channel: { label: 'channel handle', condition: 'The channel handle is the only property.' },
        channelTime: {
          label: 'channel time order',
          condition: 'A channel first page requests the largest page in time order.',
        },
        emptyReference: {
          label: 'empty video reference',
          condition: 'An empty video string is left for reference normalization.',
        },
        cursor: { label: 'cursor alone', condition: 'Only the previous cursor is supplied.' },
        whitespaceCursor: {
          label: 'nonempty whitespace cursor',
          condition: 'Cursor decoding handles a nonempty string consisting of spaces.',
        },
      },
    },
    rejected: {
      id: 'unit.listCommentThreadsInputSchema.rejected',
      title: 'rejects invalid parent comment listing arguments',
      condition: 'The input violates a field or combination rule for parent comment listings.',
      expectedResult: 'The public schema and Zod both reject the input.',
      patterns: {
        empty: { label: 'empty input', condition: 'No target or cursor is supplied.' },
        onlyOptions: {
          label: 'options only',
          condition: 'The input supplies order and page size without a target.',
        },
        bothTargets: {
          label: 'video and channel',
          condition: 'A first page specifies both targets.',
        },
        cursorVideo: {
          label: 'cursor and video',
          condition: 'The continuation repeats a video reference.',
        },
        cursorChannel: {
          label: 'cursor and channel',
          condition: 'The continuation repeats a channel reference.',
        },
        cursorOrder: { label: 'cursor and order', condition: 'The continuation adds an order.' },
        cursorSize: { label: 'cursor and size', condition: 'The continuation adds a page size.' },
        channelRelevance: {
          label: 'channel relevance order',
          condition: 'A channel first page requests relevance order.',
        },
        unknownOrder: {
          label: 'unsupported order',
          condition: 'The video order is outside the supported values.',
        },
        zero: { label: 'zero page size', condition: 'A video first page requests zero items.' },
        overLimit: {
          label: 'over maximum page size',
          condition: 'A channel first page requests more than one hundred items.',
        },
        fraction: {
          label: 'fractional page size',
          condition: 'The requested size is not an integer.',
        },
        stringSize: {
          label: 'string page size',
          condition: 'The requested size is a numeric string.',
        },
        nullVideo: { label: 'null video', condition: 'The video reference is null.' },
        numberChannel: {
          label: 'numeric channel',
          condition: 'The channel reference is a number.',
        },
        emptyCursor: { label: 'empty cursor', condition: 'The cursor is an empty string.' },
        numberCursor: { label: 'numeric cursor', condition: 'The cursor is a number.' },
        unknownFirstPage: {
          label: 'unexpected first page field',
          condition: 'A video first page includes an unknown property.',
        },
        unknownContinuation: {
          label: 'unexpected continuation field',
          condition: 'A continuation includes an unknown property.',
        },
        nullInput: { label: 'null input', condition: 'The whole argument is null.' },
      },
    },
    explicitUndefined: {
      id: 'unit.listCommentThreadsInputSchema.explicitUndefined',
      title: 'rejects explicitly undefined fields in JavaScript',
      condition: 'A property is present with the JavaScript value undefined.',
      expectedResult: 'Zod rejects the input.',
      patterns: {
        video: {
          label: 'undefined video',
          condition: 'A channel first page also includes an undefined video.',
        },
        channel: {
          label: 'undefined channel',
          condition: 'A video first page also includes an undefined channel.',
        },
        order: {
          label: 'undefined order',
          condition: 'A video first page explicitly sets order to undefined.',
        },
        pageSize: {
          label: 'undefined page size',
          condition: 'A channel first page explicitly sets page size to undefined.',
        },
        cursor: {
          label: 'undefined cursor',
          condition: 'A video first page explicitly sets the cursor to undefined.',
        },
        continuationOrder: {
          label: 'undefined continuation order',
          condition: 'A continuation explicitly sets order to undefined.',
        },
      },
    },
    publicFields: {
      id: 'unit.listCommentThreadsInputSchema.publicFields',
      title: 'describes first page defaults and the continuation cursor',
      condition: 'An MCP client inspects the public input schema.',
      expectedResult:
        'The schema describes the default size of twenty, time order, and the previous nextCursor, with no defaults assigned to either first page option.',
    },
    parsedType: {
      id: 'unit.listCommentThreadsInputSchema.parsedType',
      title: 'preserves mutually exclusive first page and continuation types',
      condition:
        'TypeScript compares the parsed type, the handler input, and independently specified argument forms.',
      expectedResult:
        'The types accept the three supported forms and exclude conflicting targets, unsupported orders, continuation options, and explicitly undefined properties.',
    },
  },
} satisfies CaseSuite
