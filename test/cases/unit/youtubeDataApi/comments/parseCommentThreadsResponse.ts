import type { CaseSuite } from '#test/cases/types'

/** Case definitions for assembling one page of published parent comments. */
export const parseCommentThreadsResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/comments/parseCommentThreadsResponse.test.ts',
  cases: {
    order: {
      id: 'unit.parseCommentThreadsResponse.order',
      title: 'preserves published threads in YouTube order with duplicates',
      condition: 'A video page includes two published parents, one repeated, and one held comment.',
      expectedResult:
        'Returns the three published entries in their original order with the exact continuation token.',
    },
    channel: {
      id: 'unit.parseCommentThreadsResponse.channel',
      title: 'accepts parents from different videos of the requested channel',
      condition:
        'A channel page contains two parents from different videos by the same owner. Only the second parent shares its ID with its thread.',
      expectedResult:
        'Returns both thread IDs, parent IDs and video IDs with a null token on the last page.',
    },
    empty: {
      id: 'unit.parseCommentThreadsResponse.empty',
      title: 'preserves continuation state when no published rows remain',
      condition: 'The items array is empty or contains only excluded rows.',
      expectedResult:
        'Returns an empty threads array and the exact next token, or null on the final page.',
      patterns: {
        emptyFinal: { label: 'empty final page', condition: 'The page has no rows or token.' },
        filteredFinal: {
          label: 'excluded final row',
          condition: 'The page has only a held row and an explicit null token.',
        },
        emptyWithToken: {
          label: 'empty intermediate page',
          condition: 'The page has no rows and a continuation token.',
        },
        filteredWithToken: {
          label: 'excluded intermediate row',
          condition: 'The page has a held row and a continuation token.',
        },
      },
    },
    invalid: {
      id: 'unit.parseCommentThreadsResponse.invalid',
      title: 'rejects malformed pages and reports the original response path',
      condition: 'The response, items array, token or a row is malformed.',
      expectedResult:
        'Returns error 3006 with the diagnostic path and no partially assembled page.',
      patterns: {
        nullResponse: { label: 'null response', condition: 'The response is null.' },
        arrayResponse: { label: 'array response', condition: 'The response is an array.' },
        missingItems: {
          label: 'items missing',
          condition: 'Only a continuation token is supplied.',
        },
        invalidItems: { label: 'invalid items', condition: 'The items property is an object.' },
        emptyToken: { label: 'empty token', condition: 'The next token is an empty string.' },
        numericToken: { label: 'numeric token', condition: 'The next token is a number.' },
        missingThreadId: {
          label: 'missing thread ID after earlier rows',
          condition:
            'The third row has a parent ID but no thread ID after an excluded row and a published row.',
        },
        emptyThreadId: { label: 'empty thread ID', condition: 'The thread ID is an empty string.' },
        whitespaceThreadId: {
          label: 'space in thread ID',
          condition: 'The thread ID contains a space.',
        },
        missingParentId: {
          label: 'missing parent ID after earlier rows',
          condition: 'The third row lacks a parent ID after an excluded row and a published row.',
        },
        unknownModerationStatus: {
          label: 'unknown moderation status',
          condition: 'The second row has an unknown status after a published row.',
        },
      },
    },
    targetMismatch: {
      id: 'unit.parseCommentThreadsResponse.targetMismatch',
      title: 'rejects a page with a parent outside the requested target',
      condition: 'The second published row belongs to a different target.',
      expectedResult: 'Returns error 3006 without the earlier parent or the continuation token.',
      patterns: {
        video: { label: 'wrong video', condition: 'The second row belongs to another video.' },
        channel: {
          label: 'wrong channel',
          condition: 'The video owner of the second row is a different channel.',
        },
      },
    },
  },
} as const satisfies CaseSuite
