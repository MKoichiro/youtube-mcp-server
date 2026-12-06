import type { CaseSuite } from '#test/cases/types'

/** Exercise reply retrieval through the OAuth SDK and a loopback endpoint. */
export const fetchCommentRepliesPageSuite = {
  testFile: 'test/integration/youtubeDataApi/comments/fetchCommentRepliesPage.test.ts',
  cases: {
    pages: {
      id: 'integration.fetchCommentRepliesPage.pages',
      title: 'requests one page at a time for the same parent comment',
      condition:
        'The first page contains only a held reply and an opaque token. The next page mixes held and published replies.',
      expectedResult:
        'Each call sends one OAuth GET with the parent ID, page size, plain text and reply fields. Only the second sends the token. The first returns an empty list and retains the token. The second returns the published reply and a null token.',
    },
    rejection: {
      id: 'integration.fetchCommentRepliesPage.rejection',
      title: 'classifies the API error for the requested reply page',
      condition: 'The endpoint returns a YouTube HTTP error.',
      expectedResult: 'The original context determines the error after one request.',
      patterns: {
        missingParent: {
          label: 'unavailable parent',
          condition: 'HTTP 404 includes commentNotFound.',
          expectedResult: 'Returns error 3014 with target parent comment.',
        },
        firstPage: {
          label: 'token reason on first page',
          condition: 'HTTP 400 includes invalidPageToken although no token was sent.',
          expectedResult: 'Returns HTTP error 3003 with status 400.',
        },
        continuation: {
          label: 'rejected continuation',
          condition: 'HTTP 400 includes invalidPageToken after sending a page token.',
          expectedResult: 'Returns comment cursor error 2010.',
        },
        unauthorized: {
          label: 'OAuth unauthorized',
          condition: 'HTTP 401 includes keyInvalid for an OAuth request.',
          expectedResult: 'Returns HTTP error 3003 with status 401.',
        },
      },
    },
    wrongParent: {
      id: 'integration.fetchCommentRepliesPage.wrongParent',
      title: 'rejects the whole page when a reply belongs to another parent',
      condition:
        'A reply for another parent follows a matching reply, and the page has a continuation token.',
      expectedResult: 'Returns error 3006 without page data after one request.',
    },
    disconnected: {
      id: 'integration.fetchCommentRepliesPage.disconnected',
      title: 'propagates a network failure on a continuation request',
      condition: 'The server closes the connection before sending the next page.',
      expectedResult: 'Returns network error 3002 without page data after one request.',
    },
    redirect: {
      id: 'integration.fetchCommentRepliesPage.redirect',
      title: 'refuses a redirect from the reply listing endpoint',
      condition: 'The OAuth endpoint redirects to another path.',
      expectedResult: 'Returns network error 3002 and contacts only the original path.',
    },
    beforeAbort: {
      id: 'integration.fetchCommentRepliesPage.beforeAbort',
      title: 'propagates cancellation before sending the reply request',
      condition: 'The signal has already been aborted.',
      expectedResult: 'Rejects with the original reason and sends zero requests.',
    },
    duringAbort: {
      id: 'integration.fetchCommentRepliesPage.duringAbort',
      title: 'propagates cancellation while receiving a reply page',
      condition: 'The signal aborts when the endpoint receives the continuation request.',
      expectedResult: 'Rejects with the original reason after one request.',
    },
  },
} as const satisfies CaseSuite
