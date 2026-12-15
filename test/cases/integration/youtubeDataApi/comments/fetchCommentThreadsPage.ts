import type { CaseSuite } from '#test/cases/types'

/** Exercise parent comment retrieval through the OAuth SDK and a loopback endpoint. */
export const fetchCommentThreadsPageSuite = {
  testFile: 'test/integration/youtubeDataApi/comments/fetchCommentThreadsPage.test.ts',
  cases: {
    pages: {
      id: 'integration.fetchCommentThreadsPage.pages',
      title: 'requests the first and next pages for the selected target',
      condition:
        'YouTube returns a held parent and a token on the first page, then a public parent whose thread ID differs from its comment ID.',
      expectedResult:
        'One OAuth GET per call requests the target, order, limit, snippet and published plain-text fields. The second GET alone sends the original token. The first page retains that token and the last returns the public parent with both IDs and a null token.',
      patterns: {
        video: {
          label: 'video by relevance',
          condition: 'The request selects videoId and relevance order.',
        },
        channel: {
          label: 'channel by time',
          condition: 'The request selects allThreadsRelatedToChannelId and time order.',
        },
      },
    },
    rejection: {
      id: 'integration.fetchCommentThreadsPage.rejection',
      title: 'classifies a rejected request with its original listing context',
      condition: 'The endpoint returns a YouTube error response.',
      expectedResult:
        'Returns the corresponding public failure without the upstream message after one request.',
      patterns: {
        disabled: {
          label: 'disabled comments',
          condition: 'HTTP 403 includes commentsDisabled.',
          expectedResult: 'Returns error 3013.',
        },
        videoMissing: {
          label: 'missing video',
          condition: 'HTTP 404 includes videoNotFound for the selected video.',
          expectedResult: 'Returns error 3014 with target video.',
        },
        channelMissing: {
          label: 'missing channel',
          condition: 'HTTP 404 includes channelNotFound for the selected channel.',
          expectedResult: 'Returns error 3014 with target channel.',
        },
        first: {
          label: 'token reason on first page',
          condition: 'HTTP 400 includes invalidPageToken although no token was sent.',
          expectedResult: 'Returns generic HTTP error 3003.',
        },
        continuation: {
          label: 'token rejected on continuation',
          condition: 'HTTP 400 includes invalidPageToken after sending a token.',
          expectedResult: 'Returns comment cursor error 2010.',
        },
        unauthorized: {
          label: 'OAuth unauthorized',
          condition: 'HTTP 401 includes keyInvalid for an OAuth request.',
          expectedResult: 'Returns HTTP error 3003 with status 401.',
        },
      },
    },
    wrongVideo: {
      id: 'integration.fetchCommentThreadsPage.wrongVideo',
      title: 'rejects a response containing a parent from another video',
      condition:
        'A row for another video follows a matching row and the page includes a continuation token.',
      expectedResult: 'Returns response error 3006 without page data after one request.',
    },
    invalidJson: {
      id: 'integration.fetchCommentThreadsPage.invalidJson',
      title: 'reports a malformed JSON response body',
      condition: 'The endpoint returns HTTP 200 with incomplete JSON.',
      expectedResult: 'Returns body error 3004 after one request.',
    },
    redirect: {
      id: 'integration.fetchCommentThreadsPage.redirect',
      title: 'refuses a redirect from the comment listing endpoint',
      condition: 'The OAuth endpoint redirects to a different path.',
      expectedResult: 'Returns network error 3002 and contacts only the original path.',
    },
    beforeAbort: {
      id: 'integration.fetchCommentThreadsPage.beforeAbort',
      title: 'propagates cancellation before sending the listing request',
      condition: 'The signal has already been aborted.',
      expectedResult: 'Rejects with the original reason and sends zero requests.',
    },
    duringAbort: {
      id: 'integration.fetchCommentThreadsPage.duringAbort',
      title: 'propagates cancellation while the listing request is in flight',
      condition: 'The signal aborts when the endpoint receives the request.',
      expectedResult: 'Rejects with the original reason after one request.',
    },
  },
} as const satisfies CaseSuite
