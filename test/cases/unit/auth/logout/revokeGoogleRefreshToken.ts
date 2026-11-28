import type { CaseSuite } from '#test/cases/types'

/** Distinguish confirmed revocation or expiry from failures retained in the store for retry. */
export const revokeGoogleRefreshTokenSuite = {
  testFile: 'test/unit/auth/logout/revokeGoogleRefreshToken.test.ts',
  cases: {
    request: {
      id: 'unit.revokeGoogleRefreshToken.request',
      title: 'posts the refresh token in the form body and accepts HTTP 200',
      condition: 'A token contains reserved form characters and the endpoint returns HTTP 200.',
      expectedResult:
        'Sends one POST to the fixed Google endpoint, with an encoded token in the form body, redirects and retries disabled. Returns success.',
    },
    invalidToken: {
      id: 'unit.revokeGoogleRefreshToken.invalidToken',
      title: 'accepts a token that Google identifies as invalid',
      condition: 'HTTP 400 includes the invalid_token error and additional private diagnostics.',
      expectedResult: 'Returns success without exposing the response after one request.',
    },
    unconfirmed: {
      id: 'unit.revokeGoogleRefreshToken.unconfirmed',
      title: 'keeps an unconfirmed HTTP outcome eligible for retry',
      condition: 'The endpoint responds without confirming revocation or an invalid token.',
      expectedResult:
        'Makes one request and returns AUTH_REVOCATION_UNCONFIRMED (3231) with only unexpected-response as its reason and no cause.',
      patterns: {
        invalidRequest: {
          label: 'invalid request',
          condition: 'HTTP 400 reports invalid_request.',
        },
        invalidGrant: { label: 'invalid grant', condition: 'HTTP 400 reports invalid_grant.' },
        description: {
          label: 'diagnostic only',
          condition: 'HTTP 400 mentions invalid_token in the description but has no error field.',
        },
        wrongType: {
          label: 'invalid field type',
          condition: 'The error field in HTTP 400 is an array containing invalid_token.',
        },
        array: {
          label: 'nested error',
          condition:
            'HTTP 400 puts the matching error in an array instead of the top-level object.',
        },
        malformed: {
          label: 'malformed JSON',
          condition: 'HTTP 400 returns invalid_token as plain text.',
        },
        empty: { label: 'empty body', condition: 'HTTP 400 has no body.' },
        unavailable: {
          label: 'service unavailable',
          condition: 'HTTP 503 returns an otherwise matching invalid_token error.',
        },
        noContent: { label: 'no content', condition: 'HTTP 204 has no body.' },
      },
    },
    connection: {
      id: 'unit.revokeGoogleRefreshToken.connection',
      title: 'discards private transport diagnostics and leaves the outcome unconfirmed',
      condition: 'The only request fails with an exception containing the token.',
      expectedResult:
        'Returns AUTH_REVOCATION_UNCONFIRMED (3231) with only request-failed as its reason and no original error.',
    },
    beforeRequest: {
      id: 'unit.revokeGoogleRefreshToken.beforeRequest',
      title: 'stops before sending a token when already interrupted',
      condition: 'The caller signal is already aborted before the function is called.',
      expectedResult: 'Returns AUTH_LOGOUT_ABORTED (3232) with empty params and sends no request.',
    },
    stopped: {
      id: 'unit.revokeGoogleRefreshToken.stopped',
      title: 'interrupts a pending request through its transport signal',
      condition: 'The transport observes an abort during its only request.',
      expectedResult: 'Returns a failure without the original error or a private diagnostic.',
      patterns: {
        caller: {
          label: 'operator interruption',
          condition: 'The caller aborts while the ten-second deadline is still pending.',
          expectedResult: 'Returns AUTH_LOGOUT_ABORTED (3232) with empty params and no cause.',
        },
        deadline: {
          label: 'request deadline',
          condition: 'The ten-second deadline expires while the caller signal is still active.',
          expectedResult:
            'Returns AUTH_REVOCATION_UNCONFIRMED (3231) with the timeout reason and no cause.',
        },
      },
    },
    confirmedOnAbort: {
      id: 'unit.revokeGoogleRefreshToken.confirmedOnAbort',
      title: 'preserves confirmation when the caller aborts as the response body is delivered',
      condition: 'The transport has read the full response body before the signal is aborted.',
      expectedResult: 'Returns success and sends exactly one request.',
      patterns: {
        revoked: { label: 'revoked', condition: 'The endpoint returned HTTP 200.' },
        invalid: { label: 'already invalid', condition: 'HTTP 400 identified an invalid token.' },
      },
    },
  },
} as const satisfies CaseSuite
