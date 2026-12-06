import type { CaseSuite } from '#test/cases/types'

/** Exercise published reply retrieval and its independence from the parent listing. */
export const handleListCommentRepliesSuite = {
  testFile: 'test/unit/tools/listCommentReplies/handleListCommentReplies.test.ts',
  cases: {
    firstPage: {
      id: 'unit.handleListCommentReplies.firstPage',
      title: 'retains the parent ID on an empty final page',
      condition: 'The caller supplies only a parent ID and the page is empty.',
      expectedResult:
        'Uses readComments and page size 20, confirms the selection, and returns the parent, empty replies and a null cursor.',
    },
    interleaved: {
      id: 'unit.handleListCommentReplies.interleaved',
      title: 'resumes parent and reply listings independently',
      condition:
        'A viewer lists one video and uses a returned parent ID to start its reply listing. The two cursors are exchanged, then resumed with the correct handlers.',
      expectedResult:
        'Rejects each exchanged cursor before authorization. Retrieves two parent pages and three reply pages with their own settings and tokens. Confirms all five pages and retains reply order and the parent ID even on empty pages.',
    },
    malformedCursor: {
      id: 'unit.handleListCommentReplies.malformedCursor',
      title: 'rejects malformed continuation before authorization',
      condition: 'The cursor contains invalid characters.',
      expectedResult: 'Returns error 2010 without authorization, retrieval or selection checks.',
    },
    viewerChanged: {
      id: 'unit.handleListCommentReplies.viewerChanged',
      title: 'rejects a continuation for a different viewer',
      condition: 'The cursor is valid but the provider returns a different selected channel.',
      expectedResult:
        'Returns error 2010 after authorization and before fetching or confirming a reply page.',
    },
    authorizationFailure: {
      id: 'unit.handleListCommentReplies.authorizationFailure',
      title: 'preserves a missing comment grant',
      condition: 'The provider fails to obtain readComments access.',
      expectedResult: 'Returns the original authorization error before fetching or confirming.',
      patterns: {
        first: { label: 'first page', condition: 'The request provides a parent ID.' },
        continued: { label: 'continuation', condition: 'The request provides a valid cursor.' },
      },
    },
    pageFailure: {
      id: 'unit.handleListCommentReplies.pageFailure',
      title: 'preserves the reply retrieval error',
      condition: 'An authorized continuation fails at the page retrieval boundary.',
      expectedResult:
        'Passes the saved parent, size and token, returns the original error and skips confirmation.',
      patterns: {
        unavailable: {
          label: 'unavailable parent',
          condition: 'YouTube cannot retrieve the requested parent comment.',
        },
        invalid: {
          label: 'invalid response',
          condition: 'The parser rejected the response for the requested parent.',
        },
      },
    },
    confirmationFailure: {
      id: 'unit.handleListCommentReplies.confirmationFailure',
      title: 'withholds retrieved replies after a selection change',
      condition:
        'The page has a visible reply and a next token but the final selection check fails.',
      expectedResult:
        'Returns the original selection error without exposing the body or the next cursor.',
    },
    cancelBeforeStart: {
      id: 'unit.handleListCommentReplies.cancelBeforeStart',
      title: 'rejects a request aborted before entry',
      condition: 'The signal has already been aborted.',
      expectedResult:
        'Rejects with its reason without acquiring a client or retrieving or confirming a page.',
    },
    cancelDuring: {
      id: 'unit.handleListCommentReplies.cancelDuring',
      title: 'honors cancellation at every asynchronous boundary',
      condition: 'A dependency aborts the request while returning a failure.',
      expectedResult: 'Rejects with the exact abort reason and skips all later operations.',
      patterns: {
        authorize: { label: 'comment authorization', condition: 'The grant check aborts.' },
        fetch: { label: 'reply retrieval', condition: 'The page fetch aborts.' },
        confirm: { label: 'final selection check', condition: 'The selection check aborts.' },
      },
    },
  },
} as const satisfies CaseSuite
