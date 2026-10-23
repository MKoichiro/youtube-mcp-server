import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const fetchVideoResponseBodyCancellationSuite = {
  testFile: 'test/unit/youtube/fetchVideoResponseBodyCancellation.test.ts',
  cases: {
    preCancelled: {
      id: 'unit.fetchVideoInfoCancellation.preCancelled',
      title: 'rejects before sending an already cancelled request',
      condition: 'The request signal is already aborted before fetching starts.',
      expectedResult:
        'Rejects with the request reason, skips fetch, and logs one cancelled completion.',
    },
    duringIo: {
      id: 'unit.fetchVideoInfoCancellation.duringIo',
      title: 'stops pending I/O when the request is cancelled',
      condition: 'The request is cancelled while I/O is pending.',
      expectedResult:
        'Aborts the fetch signal, rejects with the request reason, and logs cancellation without the reason.',
      patterns: {
        request: {
          label: 'waiting for response headers',
          condition: 'Fetch is pending and the cancellation reason is a string.',
        },
        body: {
          label: 'reading the response body',
          condition: 'JSON reading is pending and the request reason is named TimeoutError.',
        },
      },
    },
    timeoutWithRequestSignal: {
      id: 'unit.fetchVideoInfoCancellation.timeoutWithRequestSignal',
      title: 'preserves timeout classification with an active request signal',
      condition: 'The timeout signal aborts while the request signal remains active.',
      expectedResult: 'Returns YOUTUBE_TIMEOUT with timeoutMs 10000 and logs a failed completion.',
      patterns: {
        request: {
          label: 'waiting for response headers',
          condition: 'Fetch is pending.',
        },
        body: {
          label: 'reading the response body',
          condition: 'JSON reading is pending.',
        },
      },
    },
    cancellationRace: {
      id: 'unit.fetchVideoInfoCancellation.cancellationRace',
      title: 'prioritizes request cancellation before completion',
      condition: 'Both signals abort before the pending rejection is processed.',
      expectedResult:
        'Rejects with the request reason and logs cancellation in either abort order.',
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
    duringHttpCleanup: {
      id: 'unit.fetchVideoInfoCancellation.duringHttpCleanup',
      title: 'honors request cancellation during HTTP body cleanup',
      condition: 'An HTTP 503 body cleanup aborts the request and then rejects.',
      expectedResult:
        'Attempts cleanup once and rejects with the request reason without logging a failure.',
    },
    timeoutDuringHttpCleanup: {
      id: 'unit.fetchVideoInfoCancellation.timeoutDuringHttpCleanup',
      title: 'preserves the HTTP failure when only cleanup times out',
      condition: 'An HTTP 503 body cleanup aborts only the timeout signal and then rejects.',
      expectedResult:
        'Preserves YOUTUBE_HTTP_ERROR with status 503 and excludes the cleanup cause.',
    },
    abortErrorWithoutCancellation: {
      id: 'unit.fetchVideoInfoCancellation.abortErrorWithoutCancellation',
      title: 'does not infer request cancellation from an error name',
      condition: 'Fetch rejects with AbortError while both signals remain active.',
      expectedResult: 'Returns YOUTUBE_NETWORK_ERROR and retains the original cause.',
    },
  },
} as const satisfies CaseSuite
