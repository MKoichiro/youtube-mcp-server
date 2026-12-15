import type { CaseSuite } from '#test/cases/types'

/** Check the public page and row contract for parent comment listings. */
export const listCommentThreadsOutputSchemaSuite = {
  testFile: 'test/unit/tools/listCommentThreads/schema/structuredContentSchema.test.ts',
  cases: {
    accepted: {
      id: 'unit.listCommentThreadsOutputSchema.accepted',
      title: 'accepts published parent comment pages',
      condition: 'A successful response supplies its rows and continuation cursor.',
      expectedResult:
        'The public schema accepts the page and Zod preserves its fields, values, and row order.',
      patterns: {
        emptyFinal: {
          label: 'empty final page',
          condition: 'There are no public parents and the cursor is null.',
        },
        emptyContinuation: {
          label: 'empty intermediate page',
          condition: 'There are no public parents and a continuation is available.',
        },
        values: {
          label: 'known and unavailable values',
          condition:
            'A populated parent and a parent with unavailable attributes occur in that order.',
        },
        none: {
          label: 'no viewer rating',
          condition:
            'The viewing channel has not rated a parent with no likes or replies and empty text.',
        },
        dislike: {
          label: 'negative viewer rating',
          condition:
            'The viewer disliked the comment and YouTube supplied empty author and attachment strings.',
        },
      },
    },
    invalidPage: {
      id: 'unit.listCommentThreadsOutputSchema.invalidPage',
      title: 'rejects invalid page and row containers',
      condition: 'The supplied output violates the structure of a parent comment page.',
      expectedResult: 'The public schema and Zod both reject the page.',
      patterns: {
        noThreads: { label: 'missing threads', condition: 'The page has only a cursor.' },
        noCursor: { label: 'missing cursor', condition: 'The page has only a thread array.' },
        nullThreads: { label: 'null threads', condition: 'The thread list is null.' },
        emptyCursor: {
          label: 'empty cursor',
          condition: 'The provided cursor is an empty string.',
        },
        numberCursor: { label: 'numeric cursor', condition: 'The cursor is a number.' },
        rawToken: {
          label: 'raw API token',
          condition: 'The page exposes the YouTube page token as an extra property.',
        },
        nullRow: { label: 'null parent', condition: 'One entry of the thread array is null.' },
        replies: {
          label: 'embedded replies',
          condition: 'A parent row includes an extra array of replies.',
        },
        moderation: {
          label: 'moderation status',
          condition: 'A parent row includes the internal moderation status.',
        },
      },
    },
    invalidField: {
      id: 'unit.listCommentThreadsOutputSchema.invalidField',
      title: 'rejects invalid values on a published parent',
      condition: 'One field in a complete parent row has an invalid value.',
      expectedResult: 'The public schema and Zod both reject the page.',
      patterns: {
        threadNull: { label: 'null thread ID', condition: 'The thread ID is null.' },
        threadEmpty: { label: 'empty thread ID', condition: 'The thread ID is empty.' },
        threadSpace: {
          label: 'spaces in thread ID',
          condition: 'The thread ID contains whitespace.',
        },
        parentNull: { label: 'null parent ID', condition: 'The top-level comment ID is null.' },
        parentEmpty: { label: 'empty parent ID', condition: 'The top-level comment ID is empty.' },
        parentSpace: {
          label: 'spaces in parent ID',
          condition: 'The parent ID contains whitespace.',
        },
        videoNull: { label: 'null video ID', condition: 'The video ID is null.' },
        videoShort: { label: 'short video ID', condition: 'The video ID has too few characters.' },
        videoCharacter: {
          label: 'invalid video ID character',
          condition: 'The video ID has the right length but contains a slash.',
        },
        owner: {
          label: 'invalid video owner ID',
          condition: 'The video owner channel ID lacks the required prefix.',
        },
        author: { label: 'invalid author ID', condition: 'The author channel ID is too short.' },
        badText: { label: 'invalid display text', condition: 'The display text is a number.' },
        badOriginal: {
          label: 'invalid original text',
          condition: 'The original text is a boolean.',
        },
        badImage: { label: 'invalid image URL', condition: 'The attachment URL is an object.' },
        badName: { label: 'invalid author name', condition: 'The display name is a number.' },
        badAuthorUrl: {
          label: 'invalid author URL',
          condition: 'The author channel URL is a boolean.',
        },
        badPublished: {
          label: 'invalid publication date',
          condition: 'The publication date specifies February 30.',
        },
        badUpdated: {
          label: 'invalid update time',
          condition: 'The update time omits the time zone.',
        },
        unknownRating: {
          label: 'invalid viewer rating',
          condition: 'The rating is outside the supported enumeration.',
        },
        negativeLikes: { label: 'negative likes', condition: 'The number of likes is negative.' },
        fractionLikes: { label: 'fractional likes', condition: 'The like count is fractional.' },
        unsafeLikes: {
          label: 'unsafe like count',
          condition: 'The like count is above the safe integer limit.',
        },
        negativeReplies: {
          label: 'negative reply count',
          condition: 'The reply count is negative.',
        },
        fractionReplies: {
          label: 'fractional replies',
          condition: 'The reply count is fractional.',
        },
        unsafeReplies: {
          label: 'unsafe reply count',
          condition: 'The reply count is above the safe integer limit.',
        },
      },
    },
    missingField: {
      id: 'unit.listCommentThreadsOutputSchema.missingField',
      title: 'requires every public parent field',
      condition:
        'Each public field, including the thread ID, is removed in turn from a complete row.',
      expectedResult: 'The public schema and Zod reject each incomplete parent.',
    },
    rowType: {
      id: 'unit.listCommentThreadsOutputSchema.rowType',
      title: 'preserves the public parent type',
      condition:
        'TypeScript compares the keys and field types from the output schema with the published API row.',
      expectedResult: 'Both row types have the same keys and are mutually assignable.',
    },
  },
} satisfies CaseSuite
