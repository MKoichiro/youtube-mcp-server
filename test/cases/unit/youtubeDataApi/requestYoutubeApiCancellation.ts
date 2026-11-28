import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Preserve existing IDs and pattern keys. */
export const requestYoutubeApiCancellationSuite = {
  testFile: 'test/unit/youtubeDataApi/requestYoutubeApiCancellation.test.ts',
  cases: {
    preCancelled: {
      id: 'unit.fetchVideoInfoCancellation.preCancelled',
      title: 'rejects before sending an already cancelled request',
      condition: 'The request signal is already aborted before the SDK is called.',
      expectedResult:
        'Rejects with the request reason, skips the SDK and deadline creation, and logs one cancelled completion.',
    },
    duringIo: {
      id: 'unit.fetchVideoInfoCancellation.duringIo',
      title: 'stops pending I/O when the request is cancelled',
      condition: 'The request is cancelled after the pending I/O has started.',
      expectedResult:
        'Aborts the SDK signal, rejects with the exact request reason, destroys an acquired body, and logs cancellation once without the reason.',
      patterns: {
        request: {
          label: 'waiting for response headers',
          condition: 'The API call is pending and the cancellation reason is a string.',
        },
        body: {
          label: 'reading the response body',
          condition: 'A Node.js Readable is pending and the request reason is named TimeoutError.',
        },
      },
    },
    timeoutWithRequestSignal: {
      id: 'unit.fetchVideoInfoCancellation.timeoutWithRequestSignal',
      title: 'preserves timeout classification with an active request signal',
      condition: 'The timeout signal aborts while the request signal remains active.',
      expectedResult:
        'Returns YOUTUBE_TIMEOUT (3001) with timeoutMs 10000 and the I/O cause, uses one deadline and one SDK call, destroys an acquired body, and logs one failed completion.',
      patterns: {
        request: {
          label: 'waiting for response headers',
          condition: 'The API call is pending.',
        },
        body: {
          label: 'reading the response body',
          condition: 'Reading the successful response stream is pending.',
        },
      },
    },
    cancellationRace: {
      id: 'unit.fetchVideoInfoCancellation.cancellationRace',
      title: 'prioritizes request cancellation before completion',
      condition: 'Both signals abort before the pending SDK rejection is processed.',
      expectedResult:
        'Rejects with the exact request reason and logs cancellation once in either abort order.',
      patterns: {
        timeoutFirst: {
          label: 'timeout first',
          condition: 'The timeout signal aborts first.',
        },
        cancellationFirst: {
          label: 'request cancellation first',
          condition: 'The request signal aborts first.',
        },
      },
    },
    afterSdkResponse: {
      id: 'unit.fetchVideoInfoCancellation.afterSdkResponse',
      title: 'destroys an acquired body when cancellation precedes consumption',
      condition: 'The SDK resolves with a Readable and the request aborts before its continuation.',
      expectedResult:
        'Rejects with the exact request reason, skips body reading, destroys the body once, and logs one cancelled completion.',
    },
    afterBodyRead: {
      id: 'unit.fetchVideoInfoCancellation.afterBodyRead',
      title: 'honors cancellation after the body has been read',
      condition: 'The request aborts on the successful body end event before the reader resumes.',
      expectedResult:
        'Rejects with the exact request reason, destroys the finished body, and logs one cancelled completion.',
    },
    duringHttpBody: {
      id: 'unit.fetchVideoInfoCancellation.duringHttpBody',
      title: 'prioritizes cancellation while reading an HTTP error body',
      condition: 'The request aborts while an HTTP 503 response stream remains unfinished.',
      expectedResult:
        'Rejects with the exact request reason instead of returning an HTTP failure, destroys the body, and logs one cancelled completion.',
    },
    timeoutDuringHttpBody: {
      id: 'unit.fetchVideoInfoCancellation.timeoutDuringHttpBody',
      title: 'preserves HTTP classification when its body reaches the deadline',
      condition: 'The single deadline expires while reading an unfinished HTTP 503 response body.',
      expectedResult:
        'Returns YOUTUBE_API_ERROR (3010) with status 503 and no cause, leaves the request signal active, destroys the body, and logs one failed completion.',
    },
    duringHttpCleanup: {
      id: 'unit.fetchVideoInfoCancellation.duringHttpCleanup',
      title: 'honors request cancellation during HTTP body cleanup',
      condition: 'Destroying the completed HTTP 503 body aborts the request and then throws.',
      expectedResult:
        'Attempts cleanup once and rejects with the exact request reason, logging cancellation once without a failed completion.',
    },
    timeoutDuringHttpCleanup: {
      id: 'unit.fetchVideoInfoCancellation.timeoutDuringHttpCleanup',
      title: 'preserves the HTTP failure when only cleanup times out',
      condition: 'Destroying the completed HTTP 503 body aborts only the deadline and then throws.',
      expectedResult:
        'Preserves YOUTUBE_API_ERROR (3010) with status 503 and no cause, destroys the body once, and logs one failed completion.',
    },
    duringSuccessCleanup: {
      id: 'unit.fetchVideoInfoCancellation.duringSuccessCleanup',
      title: 'prioritizes cancellation during successful body cleanup',
      condition: 'Destroying a completed HTTP 200 body aborts the request before final completion.',
      expectedResult:
        'Destroys the body once and rejects with the exact request reason, logging cancellation once without a successful completion.',
    },
    alreadyDestroyedBody: {
      id: 'unit.fetchVideoInfoCancellation.alreadyDestroyedBody',
      title: 'does not destroy an already closed body again',
      condition:
        'The SDK returns HTTP 200 with a Readable whose destruction and close have finished.',
      expectedResult:
        'Returns YOUTUBE_BODY_ERROR (3004) without another destroy call and logs one failed completion.',
    },
    abortErrorWithoutCancellation: {
      id: 'unit.fetchVideoInfoCancellation.abortErrorWithoutCancellation',
      title: 'does not infer request cancellation from an error name',
      condition: 'The API call rejects with AbortError while both signals remain active.',
      expectedResult:
        'Returns YOUTUBE_NETWORK_ERROR (3002), retains the original cause, and logs one failed completion.',
    },
  },
} as const satisfies CaseSuite
