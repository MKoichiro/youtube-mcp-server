import type { CaseSuite } from '#test/cases/types'

const methods = {
  post: { label: 'new parent', condition: 'Send a commentThreads.insert request.' },
  reply: { label: 'new reply', condition: 'Send a comments.insert request.' },
  update: { label: 'edit a reply', condition: 'Send a comments.update request.' },
  delete: { label: 'delete a reply', condition: 'Send a comments.delete request.' },
} as const

/** Observe actual SDK writes, including requests rejected or interrupted in transit. */
export const commentWriteHttpSuite = {
  testFile: 'test/integration/youtubeDataApi/comments/sendCommentWrite.test.ts',
  cases: {
    success: {
      id: 'integration.commentWriteHttp.success',
      title: 'checks the channel and sends exactly the requested change',
      condition: 'The selected channel is still active and the endpoint confirms the write.',
      expectedResult:
        'After one check the original token authorizes one request with the exact method, target, query and body. The result confirms the operation.',
      patterns: methods,
    },
    parent: {
      id: 'integration.commentWriteHttp.parent',
      title: 'deletes only the parent regardless of its reply count',
      condition: 'The thread lookup verifies ownership of the top-level comment.',
      expectedResult:
        'One lookup is followed by one DELETE with only the parent ID, no reply operations and no follow-up lookup.',
      patterns: {
        none: { label: 'no replies', condition: 'The thread reports zero replies.' },
        some: { label: 'existing replies', condition: 'The thread reports two replies.' },
        unknown: { label: 'unknown count', condition: 'The response omits the count.' },
      },
    },
    selection: {
      id: 'integration.commentWriteHttp.selection',
      title: 'stops on a failed final selection check',
      condition: 'The final check runs before sending a new top-level comment.',
      expectedResult: 'Returns notExecuted with the selection error and no HTTP request.',
      patterns: {
        changed: {
          label: 'channel change',
          condition: 'The store now selects a different channel.',
        },
        unavailable: { label: 'store failure', condition: 'Reading the store fails.' },
      },
    },
    cancelled: {
      id: 'integration.commentWriteHttp.cancelled',
      title: 'propagates cancellation without sending a write',
      condition: 'The caller cancels before dispatch.',
      expectedResult: 'Rejects with the original reason. The endpoint receives no request.',
      patterns: {
        before: { label: 'before checking', condition: 'The signal is already aborted.' },
        during: {
          label: 'during the check',
          condition: 'The final check succeeds after cancellation.',
        },
      },
    },
    unauthorized: {
      id: 'integration.commentWriteHttp.unauthorized',
      title: 'does not replay an unauthorized write',
      condition: 'The endpoint returns HTTP 401 to a client capable of refreshing its token.',
      expectedResult:
        'Returns failed with error 3003 after a single request without token refresh.',
      patterns: methods,
    },
    forbidden: {
      id: 'integration.commentWriteHttp.forbidden',
      title: 'does not replay a forbidden write',
      condition: 'The endpoint returns HTTP 403 to a client capable of refreshing its token.',
      expectedResult:
        'Returns failed with error 3009 after a single request without token refresh.',
      patterns: methods,
    },
    unavailable: {
      id: 'integration.commentWriteHttp.unavailable',
      title: 'does not retry a write after HTTP 503',
      condition: 'The server returns HTTP 503 after receiving the request.',
      expectedResult: 'Returns unconfirmed with error 3606. The endpoint records a single request.',
      patterns: methods,
    },
    temporary: {
      id: 'integration.commentWriteHttp.temporary',
      title: 'does not follow a temporary redirect',
      condition: 'The write endpoint returns HTTP 307 with a local destination.',
      expectedResult: 'Returns unconfirmed after a single request to the original endpoint.',
      patterns: methods,
    },
    permanent: {
      id: 'integration.commentWriteHttp.permanent',
      title: 'does not follow a permanent redirect',
      condition: 'The write endpoint returns HTTP 308 with a local destination.',
      expectedResult: 'Returns unconfirmed after a single request to the original endpoint.',
      patterns: methods,
    },
    interrupted: {
      id: 'integration.commentWriteHttp.interrupted',
      title: 'distinguishes a lost response, a deadline and caller cancellation',
      condition: 'The local server receives exactly one reply request.',
      expectedResult: 'Returns unconfirmed with error 3606 and makes no additional request.',
      patterns: {
        disconnected: {
          label: 'lost connection',
          condition: 'The server disconnects before sending headers.',
        },
        partial: {
          label: 'partial response',
          condition: 'The connection drops after the first body chunk.',
        },
        deadline: {
          label: 'request deadline',
          condition: 'The request deadline expires before the headers arrive.',
        },
        bodyDeadline: {
          label: 'body deadline',
          condition: 'The deadline expires while reading the first chunk.',
        },
        bodyCancelled: {
          label: 'caller cancellation',
          condition: 'The caller aborts while the client is reading the body.',
          expectedResult:
            'Rejects with the original caller reason and makes no additional request.',
        },
      },
    },
  },
} as const satisfies CaseSuite
