import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const trackLegacyHttpResponseSuite = {
  testFile: 'test/unit/transport/trackLegacyHttpResponse.test.ts',
  cases: {
    empty: {
      id: 'unit.trackLegacyHttpResponse.empty',
      title: 'releases a response with no body immediately',
      condition: 'The transport returns an HTTP 202 response without a body.',
      expectedResult:
        'Returns the original response and calls release exactly once before returning.',
    },
    transfer: {
      id: 'unit.trackLegacyHttpResponse.transfer',
      title: 'holds the session until the response body finishes',
      condition: 'The transport streams two chunks and then ends the response.',
      expectedResult:
        'Preserves bytes, status, status text and headers, and releases once after the last chunk.',
    },
    failure: {
      id: 'unit.trackLegacyHttpResponse.failure',
      title: 'releases an unsuccessful response transfer',
      condition: 'The response source fails while the consumer is awaiting data.',
      expectedResult:
        'The read rejects with the source error and the session use is released once.',
    },
    cancel: {
      id: 'unit.trackLegacyHttpResponse.cancel',
      title: 'cancels the original response and releases its use of the session',
      condition: 'The source stream stays open.',
      expectedResult:
        'Cancels the source once with the original reason and releases the session use once.',
      patterns: {
        reader: { label: 'reader cancellation', condition: 'The consumer cancels the reader.' },
        disconnect: {
          label: 'HTTP disconnect',
          condition: 'The request signal is aborted while a read is pending.',
        },
        disconnectedBefore: {
          label: 'prior disconnect',
          condition: 'The request signal is already aborted when monitoring begins.',
        },
      },
    },
  },
} as const satisfies CaseSuite
