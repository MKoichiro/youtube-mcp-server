import type { CaseSuite } from '#test/cases/types'

/** Cover the local HTTP callback responses sent to the browser and the login flow. */
export const handleLoginCallbackRequestSuite = {
  testFile: 'test/integration/auth/login/callback/handleLoginCallbackRequest.test.ts',
  cases: {
    callback: {
      id: 'integration.handleLoginCallbackRequest.callback',
      title: 'sends a fixed browser message and returns the login outcome',
      condition: 'A GET reaches the expected host, port and path.',
      expectedResult:
        'The browser receives plain text with caching and referrers disabled. The handler returns the code or a classified AppError without a cause.',
      patterns: {
        code: {
          label: 'authorization code',
          condition: 'The supplied state matches and the code includes an encoded plus sign.',
          expectedResult: 'Returns the decoded code and sends status 200 with the receipt message.',
        },
        denied: {
          label: 'consent denied',
          condition: 'The provider reports access_denied with the matching state.',
          expectedResult:
            'Returns AUTH_CONSENT_DENIED (3220) with empty params and sends status 200 with the failure message.',
        },
        provider: {
          label: 'provider error',
          condition: 'The provider supplies another error and a private description.',
          expectedResult:
            'Returns AUTH_CONSENT_FAILED (3221) with empty params and sends status 200 with the fixed failure message.',
        },
        state: {
          label: 'different state',
          condition: 'The code is paired with a different state.',
          expectedResult:
            'Returns AUTH_CALLBACK_INVALID (3219) with params.reason set to state-mismatch and sends status 400 with the fixed failure message.',
        },
        malformed: {
          label: 'malformed callback',
          condition: 'The matching state is paired with both a code and a refusal.',
          expectedResult:
            'Returns AUTH_CALLBACK_INVALID (3219) with params.reason set to invalid-parameters and sends status 400 with the fixed failure message.',
        },
      },
    },
    unrelated: {
      id: 'integration.handleLoginCallbackRequest.unrelated',
      title: 'leaves the login pending for an unrelated request',
      condition: 'A request is followed by a valid callback on the same listener.',
      expectedResult:
        'Sends 404 or 405 with an empty body and returns undefined. The subsequent callback yields the code.',
      patterns: {
        path: { label: 'unrelated path', condition: 'A GET requests an icon on the correct host.' },
        host: { label: 'other host', condition: 'The supplied Host uses a different hostname.' },
        port: { label: 'other port', condition: 'The supplied Host has no listener port.' },
        method: {
          label: 'other method',
          condition: 'A POST targets the correct callback URI.',
          expectedResult:
            'Sends 405 with Allow: GET, returns undefined and accepts the next callback.',
        },
      },
    },
  },
} as const satisfies CaseSuite
