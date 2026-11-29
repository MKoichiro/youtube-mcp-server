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
        'Sends one POST to the Google token endpoint with the original code, client credentials, verifier, grant type and redirect URI. Redirects are rejected, both tokens and readOnly access are returned, and the SDK does not log the exchange.',
    },
    writeAccess: {
      id: 'integration.exchangeGoogleLoginCode.writeAccess',
      title: 'returns write access from the exchange response',
      condition: 'The token endpoint returns the force-ssl scope and omits the refresh token.',
      expectedResult:
        'Returns the access token, a null refresh token and readWrite access after one request.',
    },
    lookup: {
      id: 'integration.exchangeGoogleLoginCode.lookup',
      title: 'looks up the issued access token when the exchange response omits scope',
      condition: 'Google returns both tokens and omits the scope field.',
      expectedResult:
        'Calls the token endpoint once and then the token info endpoint once with the issued bearer token and redirects disabled. Returns both tokens and the confirmed access.',
      patterns: {
        read: {
          label: 'read-only access',
          condition: 'The lookup reports the youtube.readonly scope.',
          expectedResult: 'Returns readOnly access.',
        },
        write: {
          label: 'write access',
          condition: 'The lookup reports the youtube.force-ssl scope.',
          expectedResult: 'Returns readWrite access.',
        },
      },
    },
    lookupFailure: {
      id: 'integration.exchangeGoogleLoginCode.lookupFailure',
      title: 'rejects the code exchange when the scope lookup cannot confirm access',
      condition: 'The token endpoint omits scope, triggering a lookup.',
      expectedResult:
        'Makes one exchange and one lookup, and returns an error with empty params and no cause.',
      patterns: {
        denied: {
          label: 'missing permission',
          condition: 'The lookup reports only the email scope.',
          expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227).',
        },
        unavailable: {
          label: 'lookup unavailable',
          condition: 'The lookup returns HTTP 503 with a private diagnostic.',
          expectedResult: 'Returns AUTH_TOKEN_EXCHANGE_FAILED (3223).',
        },
      },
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
        emptyScope: {
          label: 'empty scope field',
          condition: 'The exchange response includes an empty scope string.',
          expectedResult: 'Returns AUTH_TOKEN_RESPONSE_INVALID (3226) without a lookup.',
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
      title: 'interrupts the in-flight exchange or scope lookup without sending another request',
      condition:
        'The exchange starts after the consent request is ready. The transport observes the combined signal.',
      expectedResult:
        'Starts a ten-second deadline for each request, then interrupts the active request.',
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
        lookupCaller: {
          label: 'operator interruption during lookup',
          condition: 'The exchange omits scope, and the operator aborts during the lookup.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) after the second request.',
        },
        lookupDeadline: {
          label: 'lookup deadline',
          condition:
            'The exchange omits scope, and the transport deadline expires during the lookup.',
          expectedResult: 'Returns AUTH_TOKEN_TIMEOUT (3225) after the second request.',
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
