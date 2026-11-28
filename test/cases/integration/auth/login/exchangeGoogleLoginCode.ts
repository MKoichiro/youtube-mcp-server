import type { CaseSuite } from '#test/cases/types'

/** Trace Google consent URL generation, authorization code exchange and token response validation. */
export const exchangeGoogleLoginCodeSuite = {
  testFile: 'test/integration/auth/login/exchangeGoogleLoginCode.test.ts',
  cases: {
    exchange: {
      id: 'integration.exchangeGoogleLoginCode.exchange',
      title: 'exchanges the callback code with the matching client and verifier',
      condition:
        'The consent request supplies a client and a verifier. Google grants the requested scope and returns both tokens.',
      expectedResult:
        'Sends one POST to the Google token endpoint with the original code, client credentials, verifier, grant type and redirect URI. Redirects are rejected, only the two tokens are returned, and the SDK does not log the exchange.',
    },
    tokenResponse: {
      id: 'integration.exchangeGoogleLoginCode.tokenResponse',
      title: 'preserves the token validation outcome after HTTP success',
      condition: 'The SDK returns a successful HTTP response with unusable credentials.',
      expectedResult: 'Returns the validation failure after one request.',
      patterns: {
        invalid: {
          label: 'missing access token',
          condition: 'Only a bearer token type is returned.',
          expectedResult:
            'Returns AUTH_TOKEN_RESPONSE_INVALID (3226) with empty params and no cause.',
        },
        scope: {
          label: 'missing permission',
          condition: 'Only the email scope was granted.',
          expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227) with empty params and no cause.',
        },
      },
    },
    http: {
      id: 'integration.exchangeGoogleLoginCode.http',
      title: 'rejects the exchange without resending the code or logging the response',
      condition: 'The token endpoint returns an unsuccessful status with private diagnostics.',
      expectedResult:
        'Sends one request and returns AUTH_TOKEN_EXCHANGE_FAILED (3223) with empty params and no cause. The SDK does not log the response.',
      patterns: {
        denied: { label: 'access denied', condition: 'The endpoint returns HTTP 403.' },
        unavailable: {
          label: 'temporarily unavailable',
          condition: 'The endpoint returns HTTP 503.',
        },
      },
    },
    connection: {
      id: 'integration.exchangeGoogleLoginCode.connection',
      title: 'rejects a failed connection without resending the code',
      condition:
        'The transport rejects with a private diagnostic before an HTTP response is available.',
      expectedResult:
        'Makes one attempt and returns AUTH_TOKEN_EXCHANGE_FAILED (3223) with empty params and no cause.',
    },
    stopped: {
      id: 'integration.exchangeGoogleLoginCode.stopped',
      title: 'interrupts the in-flight token exchange without sending another request',
      condition:
        'The exchange starts after the consent request is ready. The transport observes the combined signal.',
      expectedResult:
        'Starts the ten-second deadline at exchange time and interrupts the only request.',
      patterns: {
        caller: {
          label: 'operator interruption',
          condition: 'The operator aborts the login during the POST.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause.',
        },
        callerTimeout: {
          label: 'operator interruption with a timeout reason',
          condition: 'The operator aborts the login with a TimeoutError before the deadline.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause.',
        },
        deadline: {
          label: 'exchange deadline',
          condition: 'The transport deadline expires during the POST.',
          expectedResult: 'Returns AUTH_TOKEN_TIMEOUT (3225) with empty params and no cause.',
        },
      },
    },
    beforeExchange: {
      id: 'integration.exchangeGoogleLoginCode.beforeExchange',
      title: 'stops before exchanging the code when the operator has already cancelled',
      condition: 'The operator aborts after consent is prepared and before the exchange starts.',
      expectedResult:
        'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause before calling getToken or sending a request.',
    },
    afterResponse: {
      id: 'integration.exchangeGoogleLoginCode.afterResponse',
      title: 'discards received tokens when the operator cancels as the SDK reports them',
      condition: 'Google returns valid tokens. The operator aborts during the SDK tokens event.',
      expectedResult:
        'Makes one request and returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause.',
    },
  },
} as const satisfies CaseSuite
