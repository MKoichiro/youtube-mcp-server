import type { CaseSuite } from '#test/cases/types'

/** Case definitions for reading one reply to the requested parent comment. */
export const parseCommentReplyRowSuite = {
  testFile: 'test/unit/youtubeDataApi/comments/parseCommentReplyRow.test.ts',
  cases: {
    published: {
      id: 'unit.parseCommentReplyRow.published',
      title: 'returns the published reply with its own ID and public attributes',
      condition:
        'The reply belongs to the requested parent. Its own ID differs from the parent ID, and its author and video owner differ.',
      expectedResult:
        'Returns the reply ID, author and owner IDs, empty display text, original text, zero likes and viewer rating. The parent ID is absent from the row.',
    },
    omitted: {
      id: 'unit.parseCommentReplyRow.omitted',
      title: 'returns a minimal reply when moderation status is omitted',
      condition: 'The response supplies only the reply ID and the requested parent ID.',
      expectedResult: 'Returns the reply ID and all shared attributes with null values.',
    },
    excluded: {
      id: 'unit.parseCommentReplyRow.excluded',
      title: 'excludes a nonpublic reply before reading its public fields',
      condition: 'The reply ID, parent ID and display text have observable getters.',
      expectedResult:
        'Returns a successful null result without accessing any of the three getters.',
      patterns: {
        held: { label: 'held for review', condition: 'The reply is held for review.' },
        spam: { label: 'likely spam', condition: 'The reply is marked as likely spam.' },
        rejected: { label: 'rejected', condition: 'The reply is rejected.' },
      },
    },
    invalid: {
      id: 'unit.parseCommentReplyRow.invalid',
      title: 'rejects a malformed reply or invalid public fields',
      condition: 'The item at index three is malformed or omits a required field.',
      expectedResult:
        'Returns error 3006 without a reply and locates the failure under the original item index.',
      patterns: {
        missingItem: { label: 'null item', condition: 'The response item is null.' },
        missingSnippet: {
          label: 'missing snippet',
          condition: 'The reply has an ID but no snippet.',
        },
        unknownStatus: {
          label: 'unknown status',
          condition: 'The moderation status is an unrecognized string.',
        },
        nullStatus: {
          label: 'null status',
          condition: 'The moderation status is explicitly null.',
        },
        invalidAttribute: {
          label: 'invalid like count',
          condition: 'The public reply supplies a string like count.',
        },
        missingReplyId: { label: 'missing reply ID', condition: 'The reply ID is omitted.' },
        nullReplyId: { label: 'null reply ID', condition: 'The reply ID is null.' },
        emptyReplyId: { label: 'empty reply ID', condition: 'The reply ID is empty.' },
        spacedReplyId: { label: 'space in reply ID', condition: 'The reply ID contains a space.' },
        missingParentId: { label: 'missing parent ID', condition: 'The parent ID is omitted.' },
        nullParentId: { label: 'null parent ID', condition: 'The parent ID is null.' },
        emptyParentId: { label: 'empty parent ID', condition: 'The parent ID is empty.' },
        spacedParentId: {
          label: 'space in parent ID',
          condition: 'The parent ID contains a space.',
        },
      },
    },
    wrongParent: {
      id: 'unit.parseCommentReplyRow.wrongParent',
      title: 'rejects a published reply to another parent',
      condition:
        'The reply and parent IDs are well formed, but the parent differs from the requested ID.',
      expectedResult: 'Returns error 3006 without a reply.',
    },
  },
} as const satisfies CaseSuite
