import type { CaseSuite } from '#test/cases/types'

/** Verify the authenticated channel lookup and classification of SDK and network results. */
export const fetchLoginChannelSuite = {
  testFile: 'test/integration/auth/login/fetchLoginChannel.test.ts',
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
      expectedResult: 'Makes one request and returns an AppError with empty params and no cause.',
      patterns: {
        continuation: {
          label: 'another page',
          condition: 'One channel is visible and a next page token is present.',
          expectedResult: 'Returns AUTH_CHANNEL_UNCONFIRMED (3205).',
        },
        invalid: {
          label: 'invalid structure',
          condition: 'The items field is an object.',
          expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006).',
        },
        unreadable: {
          label: 'invalid JSON',
          condition: 'The body cannot be parsed as JSON.',
          expectedResult: 'Returns YOUTUBE_BODY_ERROR (3004) without the body.',
        },
      },
    },
    http: {
      id: 'integration.fetchLoginChannel.http',
      title: 'classifies the HTTP failure without a retry or private diagnostic',
      condition: 'The channel endpoint returns a failure with a private message.',
      expectedResult:
        'Makes one request and returns an AppError with only the HTTP status in params and no cause.',
      patterns: {
        unauthorized: {
          label: 'unauthorized',
          condition: 'The token receives HTTP 401.',
          expectedResult: 'Returns AUTH_CHANNEL_ACCESS_DENIED (3229).',
        },
        forbidden: {
          label: 'forbidden',
          condition: 'The token receives HTTP 403 for a permission failure.',
          expectedResult: 'Returns AUTH_CHANNEL_ACCESS_DENIED (3229).',
        },
        quota: {
          label: 'quota exhausted',
          condition: 'HTTP 403 reports quotaExceeded.',
          expectedResult: 'Returns YOUTUBE_QUOTA_EXCEEDED (3007).',
        },
        rate: {
          label: 'rate reason',
          condition: 'HTTP 403 reports rateLimitExceeded.',
          expectedResult: 'Returns YOUTUBE_RATE_LIMITED (3011).',
        },
        tooMany: {
          label: 'too many requests',
          condition: 'HTTP 429 has no specific error reason.',
          expectedResult: 'Returns YOUTUBE_RATE_LIMITED (3011).',
        },
        server: {
          label: 'service unavailable',
          condition: 'The endpoint returns HTTP 503.',
          expectedResult: 'Returns YOUTUBE_API_ERROR (3010).',
        },
      },
    },
    network: {
      id: 'integration.fetchLoginChannel.network',
      title: 'reports a failed connection',
      condition: 'The transport rejects with a private network diagnostic.',
      expectedResult:
        'Makes one request and returns YOUTUBE_NETWORK_ERROR (3002) with empty params and no cause or private diagnostic.',
    },
    beforeRequest: {
      id: 'integration.fetchLoginChannel.beforeRequest',
      title: 'stops before sending an interrupted login',
      condition: 'The login signal has already been aborted.',
      expectedResult:
        'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause, and sends no request.',
    },
    stopped: {
      id: 'integration.fetchLoginChannel.stopped',
      title: 'stops the in-flight channel lookup',
      condition: 'The transport sees the combined signal and a ten-second deadline is configured.',
      expectedResult: 'Returns an AppError after one request, with no cause or private diagnostic.',
      patterns: {
        caller: {
          label: 'operator interruption',
          condition: 'The operator aborts the login.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) with empty params.',
        },
        timeout: {
          label: 'deadline',
          condition: 'The request deadline expires.',
          expectedResult: 'Returns YOUTUBE_TIMEOUT (3001) with timeoutMs set to 10000.',
        },
      },
    },
    propagation: {
      id: 'integration.fetchLoginChannel.propagation',
      title: 'preserves the API failure result by reference',
      condition: 'The API request returns a quota failure carrying HTTP 403.',
      expectedResult: 'Returns the same result object after one API call.',
    },
    unexpected: {
      id: 'integration.fetchLoginChannel.unexpected',
      title: 'handles an unexpected request exception without private diagnostics',
      condition: 'The API request rejects unexpectedly while the login signal is active.',
      expectedResult:
        'Returns UNEXPECTED_ERROR (9001) with empty params and no cause or private message.',
    },
  },
} as const satisfies CaseSuite
