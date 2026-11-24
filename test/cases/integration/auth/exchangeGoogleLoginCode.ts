import type { CaseSuite } from '#test/cases/types'

/** 同意 URL の生成から認証コードの交換，トークン応答の検証までを通す結合テスト． */
export const exchangeGoogleLoginCodeSuite = {
  testFile: 'test/integration/auth/exchangeGoogleLoginCode.test.ts',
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
          expectedResult: 'Returns only invalid-token-response.',
        },
        scope: {
          label: 'missing permission',
          condition: 'Only the email scope was granted.',
          expectedResult: 'Returns only login-scope-not-granted.',
        },
      },
    },
    http: {
      id: 'integration.exchangeGoogleLoginCode.http',
      title: 'rejects the exchange without resending the code or logging the response',
      condition: 'The token endpoint returns an unsuccessful status with private diagnostics.',
      expectedResult:
        'Sends one request and returns only token-exchange-failed. The SDK does not log the response.',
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
      expectedResult: 'Makes one attempt and returns only token-exchange-failed.',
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
          expectedResult: 'Returns only login-aborted.',
        },
        deadline: {
          label: 'exchange deadline',
          condition: 'The transport deadline expires during the POST.',
          expectedResult: 'Returns only login-timeout.',
        },
      },
    },
  },
} as const satisfies CaseSuite
