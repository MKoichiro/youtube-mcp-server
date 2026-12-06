import type { CaseSuite } from '#test/cases/types'

/** Check local request resolution and viewer matching for both comment listing tools. */
export const resolveCommentPageRequestSuite = {
  testFile: 'test/unit/tools/commentPagination/resolveCommentPageRequest.test.ts',
  cases: {
    firstThreads: {
      id: 'unit.resolveCommentPageRequest.firstThreads',
      title: 'resolves the first page of parent comments',
      condition: 'A validated first-page input supplies one video or channel reference.',
      expectedResult: 'Only the normalized target, order, and page size are returned.',
      patterns: {
        video: { label: 'video ID', condition: 'The raw video ID is supplied without options.' },
        videoUrl: {
          label: 'video URL',
          condition: 'The short video URL uses relevance order and the minimum size.',
        },
        videoMaximum: {
          label: 'chronological video',
          condition: 'The video uses explicit time order and the maximum size.',
        },
        channel: {
          label: 'channel ID',
          condition: 'The raw channel ID is supplied without options.',
        },
        channelUrl: {
          label: 'channel URL',
          condition: 'The channel videos URL uses time order and the minimum size.',
        },
        handle: {
          label: 'direct handle',
          condition: 'A handle is supplied directly with the maximum size.',
        },
        handleUrl: {
          label: 'encoded handle URL',
          condition: 'The channel URL contains an encoded Unicode handle.',
        },
      },
    },
    firstReplies: {
      id: 'unit.resolveCommentPageRequest.firstReplies',
      title: 'prepares the first reply page',
      condition: 'The caller supplies the parent comment ID returned by the thread listing.',
      expectedResult:
        'The parent ID stays unchanged and the request contains only the parent ID and page size.',
      patterns: {
        defaultSize: { label: 'default size', condition: 'The size is omitted.' },
        minimum: { label: 'minimum size', condition: 'The size is one.' },
        maximum: { label: 'maximum size', condition: 'The size is one hundred.' },
      },
    },
    invalidReference: {
      id: 'unit.resolveCommentPageRequest.invalidReference',
      title: 'preserves the normalization error',
      condition: 'A string accepted by the input schema does not identify a supported reference.',
      expectedResult: 'The original input error name and code are returned.',
      patterns: {
        rawVideo: {
          label: 'invalid video',
          condition: 'A raw string is neither a video ID nor a URL.',
        },
        protocol: {
          label: 'video protocol',
          condition: 'The video URL uses an unsupported protocol.',
        },
        host: { label: 'video host', condition: 'The video URL uses an unrelated host.' },
        path: { label: 'video path', condition: 'The video URL has an unsupported path.' },
        videoId: { label: 'invalid URL video ID', condition: 'The watch URL contains a short ID.' },
        channel: { label: 'invalid channel', condition: 'The handle contains a space.' },
      },
    },
    continuation: {
      id: 'unit.resolveCommentPageRequest.continuation',
      title: 'restores the request and original viewer',
      condition: 'The correct tool receives a cursor from an earlier page.',
      expectedResult:
        'The target, size, order when applicable, and opaque token are restored. The saved viewer matches the original selection.',
      patterns: {
        videoTime: {
          label: 'chronological video',
          condition: 'The video uses chronological order and the minimum size.',
        },
        videoRelevance: {
          label: 'video relevance',
          condition: 'The video uses relevance order and the maximum size.',
        },
        channel: {
          label: 'channel target',
          condition: 'The target channel differs from the viewer.',
        },
        replies: {
          label: 'parent comment',
          condition: 'The cursor names a parent comment and the size is one.',
        },
      },
    },
    invalidCursor: {
      id: 'unit.resolveCommentPageRequest.invalidCursor',
      title: 'rejects a cursor unusable by this tool',
      condition: 'A continuation supplies an invalid cursor or one from the other comment tool.',
      expectedResult: 'The resolver returns INPUT_INVALID_COMMENT_CURSOR with code 2010.',
      patterns: {
        malformedThreads: {
          label: 'malformed thread cursor',
          condition: 'The thread listing receives damaged text.',
        },
        malformedReplies: {
          label: 'malformed reply cursor',
          condition: 'The reply listing receives damaged text.',
        },
        versionThreads: {
          label: 'thread cursor version',
          condition: 'The thread listing receives an unknown payload version.',
        },
        versionReplies: {
          label: 'reply cursor version',
          condition: 'The reply listing receives an unknown payload version.',
        },
        wrongThreads: {
          label: 'reply cursor for threads',
          condition: 'The thread listing receives a valid reply cursor.',
        },
        wrongReplies: {
          label: 'thread cursor for replies',
          condition: 'The reply listing receives a valid thread cursor.',
        },
      },
    },
    viewer: {
      id: 'unit.resolveCommentPageRequest.viewer',
      title: 'checks the current selection before reading a page',
      condition: 'The handler has acquired the currently selected channel.',
      expectedResult:
        'The first page and the saved viewer succeed. A different viewer returns error 2010.',
      patterns: {
        first: { label: 'first page', condition: 'No cursor viewer ID was supplied.' },
        same: { label: 'original viewer', condition: 'The saved viewer is still selected.' },
        different: {
          label: 'target selected as viewer',
          condition: 'The selected channel changed from the saved viewer to the target channel.',
        },
      },
    },
  },
} as const satisfies CaseSuite
