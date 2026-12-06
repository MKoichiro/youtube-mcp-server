import type { CaseSuite } from '#test/cases/types'

/** Check the version 1 cursor format for parent comment and reply listings. */
export const commentCursorCodecSuite = {
  testFile: 'test/unit/tools/commentPagination/commentCursorCodec.test.ts',
  cases: {
    valid: {
      id: 'unit.commentCursorCodec.valid',
      title: 'preserves the conditions for the next page',
      condition: 'The caller supplies validated listing conditions and an upstream token.',
      expectedResult:
        'The encoder encodes JSON in schema field order as base64url without padding, and the decoder restores all fields.',
      patterns: {
        video: {
          label: 'video relevance',
          condition: 'The video listing uses relevance order and the minimum page size.',
        },
        videoTime: {
          label: 'chronological video',
          condition: 'The video listing uses chronological order.',
        },
        channel: {
          label: 'channel target and viewer',
          condition: 'The target differs from the viewer, and the page size is the maximum.',
        },
        replies: {
          label: 'reply target',
          condition: 'The reply listing identifies the parent and has no order field.',
        },
        opaqueToken: {
          label: 'opaque page token',
          condition: 'The upstream token includes Unicode, whitespace, and punctuation.',
        },
      },
    },
    invalid: {
      id: 'unit.commentCursorCodec.invalid',
      title: 'rejects invalid version 1 listing conditions',
      condition: 'One or more fields violate the payload contract.',
      expectedResult:
        'Encoding throws ZodError and decoding an independently encoded payload returns null.',
      patterns: {
        nullRoot: { label: 'null root', condition: 'The payload is null.' },
        array: { label: 'array root', condition: 'The payload is an array.' },
        version: { label: 'unknown version', condition: 'The version is 2.' },
        versionType: { label: 'version as text', condition: 'The version is a string.' },
        noViewer: { label: 'missing viewer', condition: 'The viewer is absent.' },
        nullViewer: { label: 'null viewer', condition: 'The viewer is null.' },
        spaceViewer: { label: 'whitespace in viewer', condition: 'The viewer contains a space.' },
        noSize: { label: 'missing size', condition: 'The size is absent.' },
        zero: { label: 'zero size', condition: 'The size is zero.' },
        overLimit: { label: 'excessive size', condition: 'The size exceeds one hundred.' },
        fraction: { label: 'fractional size', condition: 'The size is not an integer.' },
        stringSize: { label: 'size as text', condition: 'The size is a string.' },
        emptyToken: { label: 'empty token', condition: 'The page token is empty.' },
        missingToken: { label: 'missing token', condition: 'The page token is absent.' },
        wrongTool: { label: 'foreign tool', condition: 'The tool names another listing.' },
        wrongCommentTool: {
          label: 'other comment tool',
          condition: 'A video target is relabeled as a reply listing.',
        },
        missingKind: {
          label: 'missing target kind',
          condition: 'The thread target kind is absent.',
        },
        missingOrder: { label: 'missing order', condition: 'The thread listing omits the order.' },
        invalidOrder: {
          label: 'unsupported order',
          condition: 'The video listing has an unknown order.',
        },
        channelRelevance: {
          label: 'channel relevance',
          condition: 'The channel listing requests relevance order.',
        },
        videoUrl: { label: 'unresolved video URL', condition: 'The video target is a URL.' },
        missingVideo: { label: 'missing video', condition: 'The video ID is absent.' },
        channelHandle: { label: 'unresolved handle', condition: 'The channel target is a handle.' },
        missingChannel: { label: 'missing channel', condition: 'The target channel ID is absent.' },
        mixedTargets: {
          label: 'multiple targets',
          condition: 'The video payload also identifies a channel.',
        },
        replyKind: {
          label: 'thread kind on replies',
          condition: 'The reply listing also has a thread target kind.',
        },
        replyOrder: {
          label: 'order on replies',
          condition: 'The reply listing also has an order.',
        },
        missingParent: {
          label: 'missing parent',
          condition: 'The reply listing omits the parent ID.',
        },
        emptyParent: { label: 'empty parent', condition: 'The parent ID is empty.' },
        spaceParent: {
          label: 'whitespace in parent',
          condition: 'The parent ID contains a space.',
        },
        unknown: { label: 'unknown field', condition: 'The payload has an unrecognized property.' },
      },
    },
    wire: {
      id: 'unit.commentCursorCodec.wire',
      title: 'rejects an invalid cursor representation',
      condition:
        'The wire string contains invalid data or is an alternative encoding of the same fields.',
      expectedResult: 'The decoder returns null.',
      patterns: {
        empty: { label: 'empty cursor', condition: 'The wire string is empty.' },
        alphabet: {
          label: 'ordinary base64 punctuation',
          condition: 'A slash occurs in the wire string.',
        },
        padding: {
          label: 'base64 padding',
          condition: 'An equals sign follows the canonical string.',
        },
        tailBits: {
          label: 'unused trailing bits',
          condition: 'Nonzero trailing bits produce the same decoded bytes.',
        },
        newline: {
          label: 'trailing newline',
          condition: 'A line break follows the canonical string.',
        },
        invalidJson: { label: 'invalid JSON', condition: 'The JSON lacks a closing brace.' },
        jsonSpace: { label: 'JSON whitespace', condition: 'A space precedes the JSON.' },
        duplicate: {
          label: 'duplicate key',
          condition: 'The parsed value hides a duplicate version key.',
        },
        reordered: {
          label: 'reordered keys',
          condition: 'The parent ID precedes the shared fields.',
        },
        invalidUtf8: {
          label: 'invalid UTF-8',
          condition: 'An invalid byte occurs within the page token.',
        },
      },
    },
    stableOrder: {
      id: 'unit.commentCursorCodec.stableOrder',
      title: 'normalizes the order of payload fields before encoding',
      condition: 'The caller supplies the reply target before the shared fields.',
      expectedResult: 'The encoder produces the canonical cursor for the same reply listing.',
    },
  },
} as const satisfies CaseSuite
