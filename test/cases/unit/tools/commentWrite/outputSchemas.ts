import type { CaseSuite } from '#test/cases/types'

/** Check runtime and public schemas for comment write results. */
export const commentWriteOutputSchemasSuite = {
  testFile: 'test/unit/tools/commentWrite/outputSchemas.test.ts',
  cases: {
    shape: {
      id: 'unit.commentWriteOutputSchemas.shape',
      title: 'requires the exact fields for a success, a stop, a rejection and an unknown outcome',
      condition:
        'Valid results include both shared API and comment-specific errors. Each top-level and requested target field is then omitted in turn.',
      expectedResult:
        'The published JSON Schema and Zod accept complete results and reject missing fields. Zod also rejects undefined and preserves the valid values.',
      patterns: {
        post: {
          label: 'parent post',
          condition: 'The new parent has matching or unavailable text and may lack the author.',
        },
        reply: {
          label: 'new reply',
          condition:
            'The returned text differs and can be empty even if the reply is held or its publication was rejected.',
        },
        update: {
          label: 'edit',
          condition:
            'A parent or reply was edited with the confirmed author and unknown visibility.',
        },
        deleteComment: {
          label: 'deletion',
          condition: 'A parent or reply was deleted without any text or visibility.',
        },
      },
    },
    mismatch: {
      id: 'unit.commentWriteOutputSchemas.mismatch',
      title: 'retains different original text for an unconfirmed edit',
      condition:
        'The verified target has different original text, including an empty string or whitespace.',
      expectedResult:
        'Both schemas accept the unconfirmed edit and parsing preserves the exact original text.',
    },
    invalid: {
      id: 'unit.commentWriteOutputSchemas.invalid',
      title: 'rejects a contradictory or malformed comment write result',
      condition: 'A field conflicts with the operation, status, or available evidence.',
      expectedResult: 'The public JSON Schema and runtime validation reject the result.',
      patterns: {
        successError: {
          label: 'post with error',
          condition: 'A confirmed post includes a rejection.',
        },
        unverifiedTarget: {
          label: 'requested target on success',
          condition: 'A confirmed post includes unverified fields.',
        },
        wrongType: { label: 'reply type', condition: 'A new reply claims to be a parent.' },
        badAuthor: {
          label: 'author handle',
          condition: 'A handle replaces the author channel ID.',
        },
        missingAuthor: {
          label: 'unknown editor',
          condition: 'A confirmed edit lacks the verified author ID.',
        },
        wrongStatus: { label: 'post on edit', condition: 'An edit returns a new post.' },
        moderation: {
          label: 'deletion visibility',
          condition: 'A confirmed deletion reports publication status.',
        },
        badVisibility: {
          label: 'invalid visibility',
          condition: 'A reply exposes an unsupported visibility value.',
        },
        textOnDelete: {
          label: 'deletion text',
          condition: 'An unconfirmed deletion includes a null text field.',
        },
        replyWithoutParent: {
          label: 'missing parent',
          condition: 'An edited reply has no parent ID.',
        },
        parentWithParent: {
          label: 'unexpected parent',
          condition: 'A deleted parent has its own parent ID.',
        },
        invalidVideo: {
          label: 'bad video ID',
          condition: 'A new post identifies its video with an invalid ID.',
        },
        multipleComments: {
          label: 'multiple IDs',
          condition: 'A deletion reports comma-separated IDs.',
        },
        wrongComparison: {
          label: 'comparison on edit',
          condition: 'An edited comment has a creation-only field.',
        },
        wrongText: {
          label: 'different text after edit',
          condition: 'A confirmed edit reports different original text.',
        },
        missingMismatch: {
          label: 'missing original',
          condition: 'A reply reports a mismatch without the returned text.',
        },
        sameText: {
          label: 'matching original',
          condition: 'A post returns text that already matched.',
        },
        unknownText: {
          label: 'unknown original',
          condition: 'A post returns text although no original was available.',
        },
        extraId: {
          label: 'unverified ID',
          condition: 'A rejected reply includes a newly created ID.',
        },
        injectedId: {
          label: 'unexpected thread ID',
          condition: 'The requested target of a new post contains a thread ID.',
        },
        nestedText: {
          label: 'private request text',
          condition: 'The requested target of an edit leaks the original request text.',
        },
        editedParent: {
          label: 'inferred parent ID',
          condition: 'A deletion target includes a parent ID absent from the request.',
        },
        creationText: {
          label: 'unverified text',
          condition: 'An unconfirmed post returns text without proving creation.',
        },
        rejectedText: {
          label: 'rejection text',
          condition: 'An explicitly rejected edit returns text.',
        },
        noError: { label: 'null error', condition: 'A rejected reply omits its error details.' },
        unconfirmedBefore: {
          label: 'uncertain before sending',
          condition: 'An unsent deletion has code 3606.',
        },
        rejectedBefore: {
          label: 'rejected before sending',
          condition: 'An unsent deletion has code 3607.',
        },
        unconfirmedFailure: {
          label: 'uncertain rejection',
          condition: 'An explicit rejection has code 3606.',
        },
        wrongFailure: {
          label: 'preflight rejection',
          condition: 'An explicit rejection has a pre-dispatch error code.',
        },
        wrongUnconfirmed: {
          label: 'rejection on uncertainty',
          condition: 'An unconfirmed deletion carries a rejection code.',
        },
        cause: { label: 'private cause', condition: 'A public error includes an internal cause.' },
      },
    },
    parsedTypes: {
      id: 'unit.commentWriteOutputSchemas.parsedTypes',
      title: 'narrows the returned evidence by operation and status',
      condition: 'TypeScript checks the inferred output types for the four operations.',
      expectedResult:
        'The types narrow parent ID, text and error by outcome. A deletion omits text and moderation.',
    },
  },
} as const satisfies CaseSuite
