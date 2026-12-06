import type { CaseSuite } from '#test/cases/types'

/** Check the public page and row contract for comment replies. */
export const listCommentRepliesOutputSchemaSuite = {
  testFile: 'test/unit/tools/listCommentReplies/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listCommentRepliesOutputSchema.accepted',
      title: 'preserves replies and their page context',
      condition: 'The response provides a parent ID, reply array and cursor.',
      expectedResult:
        'Both validators accept the page and Zod preserves all values and reply order.',
      patterns: {
        emptyFinal: {
          label: 'empty final page',
          condition: 'No replies are public and the cursor is null.',
        },
        emptyContinuation: {
          label: 'empty intermediate page',
          condition: 'No replies are public but the page has a continuation.',
        },
        ordered: {
          label: 'distinct reply IDs',
          condition:
            'Two replies arrive in descending ID order, with empty text, zero likes, no rating and unavailable values.',
        },
      },
    },
    invalidPage: {
      id: 'unit.listCommentRepliesOutputSchema.invalidPage',
      title: 'rejects an invalid reply page',
      condition: 'One page-level condition or the reply array structure is invalid.',
      expectedResult: 'Zod and the public JSON Schema validator reject the page.',
      patterns: {
        noParent: {
          label: 'missing parent',
          condition: 'An empty final page omits its parent ID.',
        },
        nullParent: { label: 'null parent', condition: 'The parent ID is null.' },
        emptyParent: { label: 'empty parent', condition: 'The parent ID is an empty string.' },
        parentSpace: {
          label: 'whitespace in parent',
          condition: 'The parent ID contains a space.',
        },
        noReplies: { label: 'missing replies', condition: 'The reply array is absent.' },
        nullReplies: { label: 'null replies', condition: 'The reply array is null.' },
        noCursor: { label: 'missing cursor', condition: 'The page omits its cursor.' },
        emptyCursor: { label: 'empty cursor', condition: 'The cursor is an empty string.' },
        rawToken: {
          label: 'extra API token',
          condition: 'The page exposes an internal continuation token.',
        },
        nullRow: { label: 'null reply', condition: 'The reply array contains a null row.' },
      },
    },
    invalidRow: {
      id: 'unit.listCommentRepliesOutputSchema.invalidRow',
      title: 'rejects an invalid reply row',
      condition: 'The page has a valid parent and a reply with an invalid or extra field.',
      expectedResult: 'Zod and the public JSON Schema validator reject the page.',
      patterns: {
        nullId: { label: 'null reply ID', condition: 'The reply ID is null.' },
        emptyId: { label: 'empty reply ID', condition: 'The reply ID is empty.' },
        idSpace: { label: 'whitespace in reply ID', condition: 'The reply ID contains a space.' },
        parentId: {
          label: 'repeated parent ID',
          condition: 'The row includes the page-level parent ID.',
        },
        video: { label: 'parent-only video ID', condition: 'The row includes a video ID.' },
        replyCount: {
          label: 'parent-only reply count',
          condition: 'The row includes a total reply count.',
        },
        moderation: {
          label: 'moderation status',
          condition: 'The row exposes the internal moderation status.',
        },
        rating: {
          label: 'invalid rating',
          condition: 'The shared viewer rating is outside its allowed values.',
        },
      },
    },
    missingField: {
      id: 'unit.listCommentRepliesOutputSchema.missingField',
      title: 'requires every public reply field',
      condition: 'Each of the twelve keys is omitted in turn from a complete reply.',
      expectedResult:
        'Both validators reject each incomplete row, including a row missing its own ID.',
    },
    rowType: {
      id: 'unit.listCommentRepliesOutputSchema.rowType',
      title: 'preserves the published reply type',
      condition: 'TypeScript compares the output row with the parsed public reply.',
      expectedResult: 'The types have the same keys and are mutually assignable.',
    },
  },
} satisfies CaseSuite
