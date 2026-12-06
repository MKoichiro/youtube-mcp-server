import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the attributes shared by parent comments and replies. */
export const commentSnippetSchemaSuite = {
  testFile: 'test/unit/youtubeDataApi/comments/commentSnippetSchema.test.ts',
  cases: {
    public: {
      id: 'unit.commentSnippetSchema.public',
      title: 'projects the shared attributes of a published comment',
      condition: 'The comment has a published or omitted moderation status.',
      expectedResult:
        'Returns all shared keys with their independently projected values and no unrelated fields.',
      patterns: {
        complete: {
          label: 'all attributes supplied',
          condition:
            'Display text and original text differ, the publication time has an offset, and author, video owner and viewer have distinct IDs.',
        },
        empty: {
          label: 'empty text, zero likes and no rating',
          condition:
            'The display text is empty, the original is absent, the like count is zero, and the viewer has not rated the comment.',
        },
        originalOnly: {
          label: 'original text only',
          condition: 'The API provides the original and an explicit dislike without display text.',
        },
        attachmentOnly: {
          label: 'attachment only',
          condition: 'The comment has an attachment URL and neither text field.',
        },
        profileOnly: {
          label: 'author profile and display name',
          condition:
            'Only the author display name, profile image and an unrelated viewer ID are present.',
        },
        omitted: { label: 'all attributes missing', condition: 'The snippet is an empty object.' },
        explicitNull: {
          label: 'all attributes null',
          condition: 'Each nullable source property is explicitly null.',
        },
        absentAuthorId: {
          label: 'missing nested author ID',
          condition: 'An author channel object omits its value.',
        },
        nullAuthorId: {
          label: 'null nested author ID',
          condition: 'An author channel object contains a null value.',
        },
      },
    },
    excluded: {
      id: 'unit.commentSnippetSchema.excluded',
      title: 'discards a nonpublic comment before reading its attributes',
      condition:
        'Reading the display text, original text or author would trigger an observable getter.',
      expectedResult: 'Parsing succeeds with null and none of those getters run.',
      patterns: {
        held: { label: 'held for review', condition: 'The comment is held for review.' },
        spam: { label: 'likely spam', condition: 'YouTube marks the comment as likely spam.' },
        rejected: { label: 'rejected', condition: 'The comment was rejected.' },
      },
    },
    invalid: {
      id: 'unit.commentSnippetSchema.invalid',
      title: 'rejects a malformed comment snippet',
      condition: 'The snippet or one of its source properties does not match the expected shape.',
      expectedResult: 'Validation fails and cannot produce public comment attributes.',
      patterns: {
        missing: { label: 'missing snippet', condition: 'The snippet is undefined.' },
        nullSnippet: { label: 'null snippet', condition: 'The snippet is null.' },
        array: { label: 'array snippet', condition: 'The snippet is an array.' },
        unknownStatus: {
          label: 'unknown moderation status',
          condition: 'The status is an unfamiliar string.',
        },
        nullStatus: {
          label: 'null moderation status',
          condition: 'The status is explicitly null.',
        },
        undefinedStatus: {
          label: 'undefined moderation status',
          condition: 'The status property is present but undefined.',
        },
        numericStatus: { label: 'numeric moderation status', condition: 'The status is a number.' },
        display: { label: 'display text type', condition: 'Display text is a number.' },
        original: { label: 'original text type', condition: 'Original text is an object.' },
        image: { label: 'attachment URL type', condition: 'The attachment URL is a boolean.' },
        publication: {
          label: 'invalid publication timestamp',
          condition: 'The publication date is invalid.',
        },
        update: {
          label: 'update timestamp without offset',
          condition: 'The update timestamp has no time zone.',
        },
        countString: {
          label: 'string count',
          condition: 'The number of likes is encoded as a string.',
        },
        negative: { label: 'negative count', condition: 'The like count is negative.' },
        fraction: { label: 'fractional count', condition: 'The like count is fractional.' },
        unsafe: {
          label: 'unsafe integer count',
          condition: 'The count exceeds the safe integer range.',
        },
        rating: {
          label: 'unknown viewer rating',
          condition: 'The viewer rating is not recognized.',
        },
        authorName: {
          label: 'author display name type',
          condition: 'The display name is a number.',
        },
        authorObject: {
          label: 'author channel wrapper type',
          condition: 'The author channel is a string instead of an object.',
        },
        authorValue: {
          label: 'invalid author channel ID',
          condition: 'The author channel value is not a valid channel ID.',
        },
        authorUrl: { label: 'author channel URL type', condition: 'The author URL is an array.' },
        owner: {
          label: 'invalid video owner channel ID',
          condition: 'The video owner ID is malformed.',
        },
      },
    },
  },
} as const satisfies CaseSuite
