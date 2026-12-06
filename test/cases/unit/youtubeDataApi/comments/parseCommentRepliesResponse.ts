import type { CaseSuite } from '#test/cases/types'

/** Case definitions for assembling a page of published replies to the requested parent. */
export const parseCommentRepliesResponseSuite = {
  testFile: 'test/unit/youtubeDataApi/comments/parseCommentRepliesResponse.test.ts',
  cases: {
    order: {
      id: 'unit.parseCommentRepliesResponse.order',
      title: 'retains published replies in API order with duplicates',
      condition: 'A page mixes published replies, one repeated, with held, spam and rejected rows.',
      expectedResult:
        'Returns the three public entries in their original order with the exact token.',
    },
    empty: {
      id: 'unit.parseCommentRepliesResponse.empty',
      title: 'preserves continuation state for a page without published replies',
      condition: 'The page contains no rows or only excluded replies.',
      expectedResult:
        'Returns an empty replies array and the exact next token, or null at the end.',
      patterns: {
        emptyFinal: {
          label: 'empty final page',
          condition: 'The items array is empty and the next token is omitted.',
        },
        filteredFinal: {
          label: 'excluded final row',
          condition: 'The page contains only a held row and an explicit null token.',
        },
        emptyWithToken: {
          label: 'empty intermediate page',
          condition: 'The items array is empty and a token is supplied.',
        },
        filteredWithToken: {
          label: 'excluded intermediate rows',
          condition: 'All rows are excluded and the page has a token.',
        },
      },
    },
    invalid: {
      id: 'unit.parseCommentRepliesResponse.invalid',
      title: 'rejects the whole page and reports the original response path',
      condition: 'The page, token or one of the reply rows is malformed.',
      expectedResult: 'Returns error 3006 with the original path and no partially assembled page.',
      patterns: {
        nullResponse: { label: 'null response', condition: 'The page is null.' },
        arrayResponse: { label: 'array response', condition: 'The page is an array.' },
        missingItems: {
          label: 'items missing',
          condition: 'Only a continuation token is supplied.',
        },
        invalidItems: { label: 'invalid items', condition: 'The items field is an object.' },
        emptyToken: {
          label: 'empty token',
          condition: 'The continuation token is an empty string.',
        },
        numericToken: { label: 'numeric token', condition: 'The continuation token is a number.' },
        missingReplyId: {
          label: 'missing reply ID',
          condition: 'The third row lacks a reply ID after a held and a published reply.',
        },
        missingParentId: {
          label: 'missing parent ID',
          condition: 'The second row lacks a parent ID after a published reply.',
        },
        unknownStatus: {
          label: 'unknown moderation status',
          condition: 'The second row has an unknown status after a published reply.',
        },
      },
    },
    wrongParent: {
      id: 'unit.parseCommentRepliesResponse.wrongParent',
      title: 'rejects the page when a published reply belongs to another parent',
      condition: 'A valid reply is followed by a reply to another parent on a page with a token.',
      expectedResult: 'Returns error 3006 without the earlier reply or the continuation token.',
    },
  },
} as const satisfies CaseSuite
