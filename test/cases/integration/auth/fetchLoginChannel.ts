import type { CaseSuite } from '#test/cases/types'

/** アクセストークンによる本人のチャンネル照合を，SDK と通信結果の分類を通して検証する． */
export const fetchLoginChannelSuite = {
  testFile: 'test/integration/auth/fetchLoginChannel.test.ts',
  cases: {
    request: {
      id: 'integration.fetchLoginChannel.request',
      title: 'looks up each account through its own authorization header',
      condition:
        'Two simultaneous logins have different access tokens. The environment sets an alternative Google universe.',
      expectedResult:
        'Each sends one GET to the standard YouTube endpoint for its own first page. It asks for two channels with IDs, titles and pagination evidence, rejects redirects, and returns its own channel with a nullable name. The SDK does not log the response.',
    },
    page: {
      id: 'integration.fetchLoginChannel.page',
      title: 'reports an unusable channel page',
      condition: 'The channel endpoint returns HTTP success.',
      expectedResult: 'Returns the failure reason after one request.',
      patterns: {
        continuation: {
          label: 'another page',
          condition: 'One channel is visible and a next page token is present.',
          expectedResult: 'Returns login-channel-unconfirmed.',
        },
        invalid: {
          label: 'invalid structure',
          condition: 'The items field is an object.',
          expectedResult: 'Returns invalid-channel-response.',
        },
        unreadable: {
          label: 'invalid JSON',
          condition: 'The body cannot be parsed as JSON.',
          expectedResult: 'Returns invalid-channel-response without the body.',
        },
      },
    },
    http: {
      id: 'integration.fetchLoginChannel.http',
      title: 'classifies the HTTP failure without a retry or private diagnostic',
      condition: 'The channel endpoint returns a failure with a private message.',
      expectedResult: 'Returns only the matching login reason after a single request.',
      patterns: {
        unauthorized: {
          label: 'unauthorized',
          condition: 'The token receives HTTP 401.',
          expectedResult: 'Returns channel-access-denied.',
        },
        forbidden: {
          label: 'forbidden',
          condition: 'The token receives HTTP 403 for a permission failure.',
          expectedResult: 'Returns channel-access-denied.',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'HTTP 403 reports quotaExceeded.',
          expectedResult: 'Returns channel-quota-exceeded.',
        },
        rate: {
          label: 'rate reason',
          condition: 'HTTP 403 reports rateLimitExceeded.',
          expectedResult: 'Returns channel-rate-limited.',
        },
        tooMany: {
          label: 'too many requests',
          condition: 'HTTP 429 has no specific error reason.',
          expectedResult: 'Returns channel-rate-limited.',
        },
        server: {
          label: 'service unavailable',
          condition: 'The endpoint returns HTTP 503.',
          expectedResult: 'Returns channel-request-failed.',
        },
      },
    },
    network: {
      id: 'integration.fetchLoginChannel.network',
      title: 'reports a failed connection',
      condition: 'The transport rejects with a private network diagnostic.',
      expectedResult: 'Makes one request and returns only channel-request-failed.',
    },
    beforeRequest: {
      id: 'integration.fetchLoginChannel.beforeRequest',
      title: 'stops before sending an interrupted login',
      condition: 'The login signal has already been aborted.',
      expectedResult: 'Returns only login-aborted without sending a request.',
    },
    stopped: {
      id: 'integration.fetchLoginChannel.stopped',
      title: 'stops the in-flight channel lookup',
      condition: 'The transport sees the combined signal and a ten-second deadline is configured.',
      expectedResult: 'Returns the stop reason after one request.',
      patterns: {
        caller: {
          label: 'operator interruption',
          condition: 'The operator aborts the login.',
          expectedResult: 'Returns only login-aborted.',
        },
        timeout: {
          label: 'deadline',
          condition: 'The request deadline expires.',
          expectedResult: 'Returns only login-timeout.',
        },
      },
    },
  },
} as const satisfies CaseSuite
