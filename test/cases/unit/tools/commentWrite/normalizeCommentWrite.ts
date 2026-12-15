import type { CaseSuite } from '#test/cases/types'

const comments = {
  parent: { label: 'parent', condition: 'The comment ID identifies the parent.' },
  reply: { label: 'reply', condition: 'The comment ID identifies a reply.' },
}

/** Verify which identifiers and text each operation retains after local video normalization. */
export const normalizeCommentWriteSuite = {
  testFile: 'test/unit/tools/commentWrite/normalizeCommentWrite.test.ts',
  cases: {
    post: {
      id: 'unit.normalizeCommentWrite.post',
      title: 'extracts the video ID and keeps the original post text separate',
      condition: 'A post contains a watch URL with a timestamp and a multiline body.',
      expectedResult:
        'The target contains only the video ID and requested channel ID. The separate text preserves whitespace, line endings and Unicode.',
    },
    reply: {
      id: 'unit.normalizeCommentWrite.reply',
      title: 'keeps both the thread ID and the parent ID for a reply',
      condition: 'A reply supplies a raw video ID and distinct thread and parent IDs.',
      expectedResult:
        'The target contains only the video, channel, thread and parent IDs. The original text is preserved separately.',
    },
    update: {
      id: 'unit.normalizeCommentWrite.update',
      title: 'keeps replacement text separate from the requested comment',
      condition: 'An edit supplies a video URL, comment identifiers and replacement text.',
      expectedResult:
        'The target contains only the video, channel, thread and comment IDs and comment type. The replacement text is unchanged.',
      patterns: comments,
    },
    delete: {
      id: 'unit.normalizeCommentWrite.delete',
      title: 'omits text entirely from a deletion',
      condition: 'A deletion supplies a video URL and comment identifiers.',
      expectedResult:
        'The target contains only the video, channel, thread and comment IDs and comment type. The normalized request has no text key.',
      patterns: comments,
    },
    invalidVideo: {
      id: 'unit.normalizeCommentWrite.invalidVideo',
      title: 'returns the video error without a requested target',
      condition: 'A reply includes an invalid video reference.',
      expectedResult: 'The video input error is preserved and the failure has no data.',
      patterns: {
        host: { label: 'unsupported host', condition: 'The URL points outside YouTube.' },
        shortId: { label: 'invalid ID', condition: 'The short URL contains a three-digit ID.' },
      },
    },
  },
} as const satisfies CaseSuite
