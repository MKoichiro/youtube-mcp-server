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
          label: 'empty 204 body',
          condition: 'The SDK supplies an empty string for HTTP 204.',
        },
      },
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
