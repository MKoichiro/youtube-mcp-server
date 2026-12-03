import type { CaseSuite } from '#test/cases/types'

/** Transport observations from a single streaming YouTube API request. */
export const sendYoutubeApiRequestSuite = {
  testFile: 'test/unit/youtubeDataApi/sendYoutubeApiRequest.test.ts',
  cases: {
    jsonResponse: {
      id: 'unit.sendYoutubeApiRequest.jsonResponse',
      title: 'returns the status and parsed JSON from one SDK call',
      condition: 'The SDK supplies a stream containing valid JSON.',
      expectedResult:
        'Returns the exact status and JSON, passes one ten-second deadline and disabled retries to the SDK, accepts all statuses, and releases the stream.',
      patterns: {
        success: {
          label: 'successful null body',
          condition: 'The response is HTTP 200 with JSON null.',
        },
        rejected: {
          label: 'HTTP rejection',
          condition: 'The response is HTTP 403 with a JSON error object.',
        },
      },
    },
    requestError: {
      id: 'unit.sendYoutubeApiRequest.requestError',
      title: 'records a request error before the response is available',
      condition: 'The SDK rejects with a cause named TimeoutError.',
      expectedResult:
        'Preserves the cause and determines timedOut from the deadline signal without retrying.',
      patterns: {
        network: { label: 'active deadline', condition: 'The deadline has not expired.' },
        deadline: {
          label: 'expired deadline',
          condition: 'The deadline expires before rejection.',
        },
      },
    },
    invalidJson: {
      id: 'unit.sendYoutubeApiRequest.invalidJson',
      title: 'retains the HTTP status when JSON parsing fails',
      condition: 'The SDK returns a body without a valid JSON value.',
      expectedResult:
        'Returns a body error with the received status, a SyntaxError, and timedOut false after a single call.',
      patterns: {
        success: { label: 'invalid success body', condition: 'The status is 200.' },
        rejected: { label: 'invalid error body', condition: 'The status is 503.' },
        empty: {
          label: 'empty 200 body',
          condition: 'The status is 200 and the stream contains no JSON.',
        },
      },
    },
    noContent: {
      id: 'unit.sendYoutubeApiRequest.noContent',
      title: 'reports HTTP 204 without parsing the SDK empty string',
      condition: 'The SDK returns HTTP 204 with its runtime empty string.',
      expectedResult:
        'Returns only the noContent kind and status 204 after one request and skips JSON parsing.',
    },
    noContentStream: {
      id: 'unit.sendYoutubeApiRequest.noContentStream',
      title: 'releases a stream on HTTP 204 without reading it',
      condition: 'The SDK supplies a readable stream for HTTP 204.',
      expectedResult:
        'Returns only the noContent kind and status 204, destroys the unread stream, and sends one request.',
    },
    noContentDeadline: {
      id: 'unit.sendYoutubeApiRequest.noContentDeadline',
      title: 'honors a deadline that expired before HTTP 204 was observed',
      condition: 'The deadline expires as the SDK returns HTTP 204 and a stream.',
      expectedResult:
        'Returns a body error with status 204, the deadline reason, and timedOut true. Releases the stream after one request.',
    },
    noContentCancelledDuringCleanup: {
      id: 'unit.sendYoutubeApiRequest.noContentCancelledDuringCleanup',
      title: 'honors client cancellation during HTTP 204 cleanup',
      condition: 'Releasing the unread stream after HTTP 204 cancels the client request.',
      expectedResult:
        'Rejects with the original client reason after releasing the stream and sends one request.',
    },
    bodyInterrupted: {
      id: 'unit.sendYoutubeApiRequest.bodyInterrupted',
      title: 'records the cause and status when the response stream fails',
      condition: 'Reading a partial 503 response fails.',
      expectedResult:
        'Returns the original stream cause and HTTP status, records whether the single deadline expired, and releases the body without retrying.',
      patterns: {
        connection: { label: 'connection interrupted', condition: 'The deadline remains active.' },
        deadline: {
          label: 'deadline during read',
          condition: 'The deadline expires during the body read.',
        },
      },
    },
    preCancelled: {
      id: 'unit.sendYoutubeApiRequest.preCancelled',
      title: 'skips sending an already cancelled request',
      condition: 'The client signal is aborted before dispatch.',
      expectedResult:
        'Rejects with the original reason and skips both the SDK and deadline creation.',
    },
    cancelledWithDeadline: {
      id: 'unit.sendYoutubeApiRequest.cancelledWithDeadline',
      title: 'prefers client cancellation when both signals abort',
      condition:
        'The deadline expires and the client cancels before the SDK rejection is observed.',
      expectedResult:
        'Aborts the combined signal and rejects with the exact client reason after one SDK call.',
    },
    cancelledAfterHeaders: {
      id: 'unit.sendYoutubeApiRequest.cancelledAfterHeaders',
      title: 'cleans up an unread response after cancellation',
      condition: 'The SDK provides the response and the client cancels before body consumption.',
      expectedResult:
        'Destroys the acquired stream without reading it and rejects with the client reason.',
    },
    cleanup: {
      id: 'unit.sendYoutubeApiRequest.cleanup',
      title: 'checks cancellation after cleaning up an invalid JSON response',
      condition: 'Destroying the stream triggers an abort and throws after parsing has failed.',
      expectedResult:
        'Destroys the stream once and preserves the body failure observed before cleanup.',
      patterns: {
        deadline: {
          label: 'deadline during cleanup',
          condition: 'Only the deadline expires during cleanup.',
        },
        client: {
          label: 'client cancels during cleanup',
          condition: 'The client cancels during cleanup.',
          expectedResult: 'Cleans up once and rejects with the original client reason.',
        },
      },
    },
  },
} as const satisfies CaseSuite
