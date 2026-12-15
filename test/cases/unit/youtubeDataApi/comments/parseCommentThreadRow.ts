import type { CaseSuite } from '#test/cases/types'

/** Case definitions for reading a parent comment from one thread. */
export const parseCommentThreadRowSuite = {
  testFile: 'test/unit/youtubeDataApi/comments/parseCommentThreadRow.test.ts',
  cases: {
    public: {
      id: 'unit.parseCommentThreadRow.public',
      title: 'returns the published parent for the requested target',
      condition: 'The comment is published and every supplied ID is consistent with the request.',
      expectedResult:
        'Returns the outer thread ID, nested parent ID, video ID, common attributes, resolved owner and reported reply count.',
      patterns: {
        matching: {
          label: 'matching owners',
          condition:
            'Both sources identify the same owner, and the thread and parent have different IDs.',
        },
        commentOwner: {
          label: 'comment owner only',
          condition:
            'Only the comment identifies the requested channel and zero replies are reported.',
        },
        threadOwner: {
          label: 'thread owner fallback',
          condition: 'The comment omits its owner and the thread identifies the requested channel.',
        },
        missingOwner: {
          label: 'unknown owner',
          condition:
            'Neither source identifies an owner, even though the request targets a channel.',
        },
      },
    },
    excluded: {
      id: 'unit.parseCommentThreadRow.excluded',
      title: 'excludes a nonpublic parent before checking public row fields',
      condition: 'The thread lacks the thread, video and parent IDs required for published rows.',
      expectedResult: 'Returns a successful null result.',
      patterns: {
        held: { label: 'held for review', condition: 'The moderation status is held for review.' },
        spam: { label: 'likely spam', condition: 'The moderation status is likely spam.' },
        rejected: { label: 'rejected', condition: 'The moderation status is rejected.' },
      },
    },
    invalid: {
      id: 'unit.parseCommentThreadRow.invalid',
      title: 'rejects an invalid thread structure or field',
      condition: 'An item at index two contains a missing or malformed value.',
      expectedResult: 'Returns error 3006 with the offending path under the original items index.',
      patterns: {
        missingParent: {
          label: 'parent missing',
          condition: 'The thread has no top-level comment.',
        },
        missingCommentSnippet: {
          label: 'comment snippet missing',
          condition: 'The parent has an ID but lacks its snippet.',
        },
        unknownStatus: {
          label: 'unknown moderation status',
          condition: 'The nested comment has an unknown moderation status.',
        },
        invalidAttribute: {
          label: 'invalid public attribute',
          condition: 'The published comment has a string like count.',
        },
        missingId: {
          label: 'parent ID missing',
          condition: 'An outer thread ID is present but the parent ID is missing.',
        },
        emptyId: { label: 'parent ID empty', condition: 'The parent ID is an empty string.' },
        multipleIds: { label: 'space in parent ID', condition: 'The parent ID contains a space.' },
        missingVideo: { label: 'video ID missing', condition: 'The thread omits its video ID.' },
        invalidVideo: {
          label: 'video ID malformed',
          condition: 'The video ID has an invalid length.',
        },
        invalidOwner: {
          label: 'thread owner malformed',
          condition: 'The thread owner is not a valid channel ID.',
        },
        negativeCount: {
          label: 'negative reply count',
          condition: 'The thread reports fewer than zero replies.',
        },
        fractionalCount: {
          label: 'fractional reply count',
          condition: 'The thread reports a fractional reply count.',
        },
      },
    },
    mismatch: {
      id: 'unit.parseCommentThreadRow.mismatch',
      title: 'rejects an inconsistent owner or request target',
      condition: 'The public row contains valid IDs.',
      expectedResult: 'Returns error 3006 without a parent row.',
      patterns: {
        owners: {
          label: 'conflicting owner fields',
          condition: 'The comment and thread identify different owners.',
        },
        video: { label: 'wrong video', condition: 'The response belongs to a different video.' },
        commentChannel: {
          label: 'wrong comment owner',
          condition:
            'Only the comment identifies the owner and it differs from the requested channel.',
        },
        threadChannel: {
          label: 'wrong thread owner',
          condition:
            'Only the thread identifies the owner and it differs from the requested channel.',
        },
      },
    },
  },
} as const satisfies CaseSuite
