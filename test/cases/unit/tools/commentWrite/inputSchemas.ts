import type { CaseSuite } from '#test/cases/types'

/** Check the public and runtime inputs for the four single-comment operations. */
export const commentWriteInputSchemasSuite = {
  testFile: 'test/unit/tools/commentWrite/inputSchemas.test.ts',
  cases: {
    shape: {
      id: 'unit.commentWriteInputSchemas.shape',
      title: 'requires exactly the fields for one operation and preserves the input',
      condition:
        'A complete request includes a video URL, the confirmed channel ID and the fields for the operation. Each field is then omitted or replaced with null or undefined.',
      expectedResult:
        'Both schemas require the exact set of keys and reject missing or null values. Parsing also rejects undefined and preserves the valid input, including whitespace and Unicode.',
      patterns: {
        post: { label: 'post', condition: 'The request contains new comment text.' },
        reply: { label: 'reply', condition: 'The thread and parent IDs are distinct.' },
        editReply: {
          label: 'edit reply',
          condition: 'The target is a reply with replacement text.',
        },
        editParent: {
          label: 'edit parent',
          condition: 'The target is a parent with replacement text.',
        },
        deleteReply: { label: 'delete reply', condition: 'The target is a reply without text.' },
        deleteParent: { label: 'delete parent', condition: 'The target is a parent without text.' },
      },
    },
    longText: {
      id: 'unit.commentWriteInputSchemas.longText',
      title: 'leaves the text length limit to YouTube',
      condition: 'A post supplies a raw video ID and a long multiline body.',
      expectedResult: 'Both schemas accept the post and parsing keeps the entire text.',
    },
    invalid: {
      id: 'unit.commentWriteInputSchemas.invalid',
      title: 'rejects an invalid comment write request',
      condition: 'The arguments violate the field or operation constraints.',
      expectedResult: 'The public JSON Schema and runtime validation both reject the input.',
      patterns: {
        handle: { label: 'channel handle', condition: 'A handle replaces the posting channel ID.' },
        shortId: { label: 'short channel ID', condition: 'The supplied channel ID is too short.' },
        videoArray: { label: 'video array', condition: 'An array contains the video URL.' },
        emptyText: { label: 'empty text', condition: 'A new parent has an empty body.' },
        blankReply: {
          label: 'blank reply',
          condition: 'A reply contains only ASCII and full-width whitespace.',
        },
        blankEdit: {
          label: 'blank edit',
          condition: 'The replacement text contains only whitespace.',
        },
        textOnDelete: { label: 'text on deletion', condition: 'A delete request includes text.' },
        threadOnPost: {
          label: 'thread on post',
          condition: 'A new parent specifies an existing thread.',
        },
        emptyThread: { label: 'empty thread ID', condition: 'The thread ID is an empty string.' },
        threads: { label: 'multiple threads', condition: 'A comma separates two thread IDs.' },
        parents: { label: 'multiple parents', condition: 'A comma separates two parent IDs.' },
        comments: {
          label: 'multiple comments',
          condition: 'A comma separates two IDs for editing.',
        },
        spacedId: { label: 'space in ID', condition: 'The deletion target ID contains a space.' },
        parentLineBreak: {
          label: 'newline in ID',
          condition: 'The parent ID ends in a line break.',
        },
        wrongType: {
          label: 'unknown type',
          condition: 'The comment type is outside the supported pair.',
        },
        replyWithCommentId: {
          label: 'wrong reply key',
          condition: 'The reply uses commentId in place of parentCommentId.',
        },
        editWithParentId: {
          label: 'wrong edit key',
          condition: 'The edit replaces commentId with parentCommentId.',
        },
        deleteWithParentId: {
          label: 'wrong deletion key',
          condition: 'The deletion replaces commentId with parentCommentId.',
        },
        extraParent: {
          label: 'extra parent ID',
          condition: 'A reply edit includes both commentId and parentCommentId.',
        },
      },
    },
    parsedTypes: {
      id: 'unit.commentWriteInputSchemas.parsedTypes',
      title: 'exposes the required fields for each operation to TypeScript',
      condition: 'The inferred input types are checked against the four operation contracts.',
      expectedResult:
        'All require a video and posting channel ID. Only replies use parentCommentId and only deletions omit text.',
    },
  },
} as const satisfies CaseSuite
