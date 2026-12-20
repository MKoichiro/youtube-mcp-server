import type { CaseSuite } from '#test/cases/types'

export const fetchSubscriptionsPageSuite = {
  testFile: 'test/integration/youtubeDataApi/subscriptions/fetchSubscriptionsPage.test.ts',
  cases: {
    list: {
      id: 'integration.fetchSubscriptionsPage.list',
      title: 'fetches a single activity page',
      condition:
        'An authorized listing asks for seven entries and descriptions. The response has a continuation.',
      expectedResult:
        'One OAuth request selects the expected fields with mine and unread. Only the returned page is read.',
    },
    check: {
      id: 'integration.fetchSubscriptionsPage.check',
      title: 'passes distinct target IDs together',
      condition:
        'A targeted lookup continues without descriptions and receives another page token.',
      expectedResult:
        'The OAuth request uses a comma-separated forChannelId, a page size of 50 and no listing order. No additional request occurs.',
    },
    invalid: {
      id: 'integration.fetchSubscriptionsPage.invalid',
      title: 'prevents an invalid filter from listing unrelated subscriptions',
      condition: 'A targeted check has an invalid ID set.',
      expectedResult: 'It rejects with a range error before sending any request.',
      patterns: {
        empty: {
          label: 'empty',
          condition: 'There are no targets.',
        },
        duplicate: {
          label: 'duplicates',
          condition: 'An ID occurs twice.',
        },
        invalid: {
          label: 'malformed',
          condition: 'An ID is invalid.',
        },
      },
    },
    rejection: {
      id: 'integration.fetchSubscriptionsPage.rejection',
      title: 'classifies the rejection without retrying',
      condition: 'The local endpoint rejects the requested page.',
      expectedResult: 'The request fails once without data.',
      patterns: {
        first: {
          label: 'initial',
          condition: 'The initial request receives invalidPageToken.',
          expectedResult: 'One request fails with 3003.',
        },
        cursor: {
          label: 'listing continuation',
          condition: 'A continued listing receives invalidPageToken.',
          expectedResult: 'One request fails with 2017.',
        },
        internal: {
          label: 'internal page',
          condition: 'A check receives invalidPageToken.',
          expectedResult: 'One request fails with 3003.',
        },
        denied: {
          label: 'permission',
          condition: 'The server denies access.',
          expectedResult: 'One request fails with 3009.',
        },
        quota: {
          label: 'quota',
          condition: 'The quota is exhausted.',
          expectedResult: 'One request fails with 3007.',
        },
        rate: {
          label: 'frequency',
          condition: 'The server returns HTTP 429.',
          expectedResult: 'One request fails with 3011.',
        },
        service: {
          label: 'service',
          condition: 'The service returns HTTP 503.',
          expectedResult: 'One request fails with 3010.',
        },
      },
    },
    failure: {
      id: 'integration.fetchSubscriptionsPage.failure',
      title: 'ends an interrupted request without a retry',
      condition: 'A read is interrupted at the local endpoint.',
      expectedResult: 'The request stops after one attempt.',
      patterns: {
        body: {
          label: 'invalid body',
          condition: 'The response is incomplete JSON.',
          expectedResult: 'The read fails once with 3004.',
        },
        timeout: {
          label: 'deadline',
          condition: 'The ten-second deadline expires.',
          expectedResult: 'The read fails once with 3001.',
        },
        cancel: {
          label: 'cancel',
          condition: 'The caller aborts the request.',
          expectedResult: 'The original cancellation reason is propagated.',
        },
        network: {
          label: 'disconnect',
          condition: 'The socket closes before the response.',
          expectedResult: 'The read fails once with 3002.',
        },
      },
    },
  },
} as const satisfies CaseSuite
