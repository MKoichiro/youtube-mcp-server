import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs stable. */
export const trackLegacyHttpResponseSuite = {
  testFile: 'test/integration/transport/trackLegacyHttpResponse.test.ts',
  cases: {
    reconnect: {
      id: 'integration.trackLegacyHttpResponse.reconnect',
      title: 'accepts a new GET on the same legacy session after HTTP disconnect',
      condition:
        'A client opens a session with the SDK transport and disconnects while its event stream awaits data.',
      expectedResult:
        'The pending read rejects with the disconnect reason, the first response releases once, and a second GET returns 200 with the same session ID.',
    },
  },
} as const satisfies CaseSuite
