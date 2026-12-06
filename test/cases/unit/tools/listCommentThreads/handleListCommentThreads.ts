import type { CaseSuite } from '#test/cases/types'

/** Exercise viewer-bound parent comment retrieval, pagination and final channel selection. */
export const handleListCommentThreadsSuite = {
  testFile: 'test/unit/tools/listCommentThreads/handleListCommentThreads.test.ts',
  cases: {
    video: {
      id: 'unit.handleListCommentThreads.video',
      title: 'resumes a video URL in relevance order',
      condition: 'The video has two ordered parents and a second empty page.',
      expectedResult:
        'Keeps all row fields, normalized video ID, viewer, size 20, order and token; confirms each page.',
    },
    channel: {
      id: 'unit.handleListCommentThreads.channel',
      title: 'uses a channel ID directly with default settings',
      condition: 'The target channel differs from the viewer.',
      expectedResult:
        'Fetches the target once in time order with size 20 and returns a confirmed empty final page.',
    },
    handlePages: {
      id: 'unit.handleListCommentThreads.handlePages',
      title: 'reads three pages with one handle lookup',
      condition:
        'The first page is empty with a continuation and the second page supplies a new token.',
      expectedResult:
        'Resolves the handle once with OAuth; preserves viewer, target and size, uses each new token and confirms all three pages.',
    },
    invalidInput: {
      id: 'unit.handleListCommentThreads.invalidInput',
      title: 'rejects invalid input before authorization',
      condition: 'A first-page reference or continuation is invalid.',
      expectedResult:
        'Returns the matching input error without starting authorization or a YouTube request.',
      patterns: {
        video: { label: 'invalid video', condition: 'The video is neither an ID nor a URL.' },
        channel: { label: 'invalid channel', condition: 'A display name is supplied.' },
        malformed: {
          label: 'malformed cursor',
          condition: 'The cursor contains invalid characters.',
        },
        replies: {
          label: 'replies cursor',
          condition: 'The cursor belongs to the reply listing tool.',
        },
      },
    },
    viewerChanged: {
      id: 'unit.handleListCommentThreads.viewerChanged',
      title: 'stops a continuation belonging to a different viewer',
      condition: 'The active viewer differs from the viewer in a valid cursor.',
      expectedResult:
        'Returns error 2010 after authorization and before lookup, fetching or confirmation.',
    },
    authorizationFailure: {
      id: 'unit.handleListCommentThreads.authorizationFailure',
      title: 'returns the original comment authorization failure',
      condition: 'The selected grant lacks comment read access.',
      expectedResult:
        'Returns the same failure before either YouTube request or final confirmation.',
    },
    lookupFailure: {
      id: 'unit.handleListCommentThreads.lookupFailure',
      title: 'returns the original handle lookup failure',
      condition: 'The OAuth handle lookup finds no channel.',
      expectedResult:
        'Returns the lookup error without fetching threads or confirming the selection.',
    },
    pageFailure: {
      id: 'unit.handleListCommentThreads.pageFailure',
      title: 'returns the original page retrieval failure',
      condition: 'Comments are disabled for the video.',
      expectedResult: 'Returns the retrieval error without calling the final check.',
    },
    confirmationFailure: {
      id: 'unit.handleListCommentThreads.confirmationFailure',
      title: 'withholds fetched comments when the selection changes',
      condition: 'A populated page has a next token, but the final selection check fails.',
      expectedResult:
        'Returns the original selection error after fetching; the page and cursor are withheld.',
    },
    cancelBeforeStart: {
      id: 'unit.handleListCommentThreads.cancelBeforeStart',
      title: 'rejects an already aborted request',
      condition: 'The signal is aborted before the handler starts.',
      expectedResult: 'Rejects with the original reason without calling any dependency.',
    },
    cancelDuring: {
      id: 'unit.handleListCommentThreads.cancelDuring',
      title: 'prioritizes cancellation at every asynchronous boundary',
      condition: 'The selected operation aborts the signal while returning a failure.',
      expectedResult: 'Rejects with the original abort reason and skips every later operation.',
      patterns: {
        authorize: { label: 'comment authorization', condition: 'The grant check aborts.' },
        lookup: { label: 'handle lookup', condition: 'The channel lookup aborts.' },
        fetch: { label: 'thread retrieval', condition: 'The page fetch aborts.' },
        confirm: { label: 'final check', condition: 'The selection check aborts.' },
      },
    },
  },
} as const satisfies CaseSuite
