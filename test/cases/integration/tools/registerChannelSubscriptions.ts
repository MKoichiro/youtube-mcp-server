import type { CaseSuite } from '#test/cases/types'

/** Each registration runs in isolation with the real SDK and a local YouTube server. */
export const registerChannelSubscriptionsSuite = {
  testFile: 'test/integration/tools/registerChannelSubscriptions.test.ts',
  cases: {
    contract: {
      id: 'integration.registerChannelSubscriptions.contract',
      title: 'validates input before dispatch and returns the verified channel data',
      condition:
        'A client discovers one tool, supplies invalid input and then sends a valid request.',
      expectedResult:
        'Discovery and SDK rejection start no runner, authorization or HTTP request. The valid input runs once and returns matching JSON text and structured data. Only private operations request read access and recheck the selected channel.',
      patterns: {
        publicDetails: {
          label: 'public details',
          condition:
            'The client replaces an empty array with a channel ID. The request uses only the API key.',
        },
        owner: {
          label: 'owner details',
          condition:
            'The client removes an explicit channel selector. The authorized channel has owner-only information.',
        },
        listing: {
          label: 'subscription page',
          condition:
            'The client removes a cursor combined with a page size. The first page is empty.',
        },
        check: {
          label: 'subscription check',
          condition:
            'The client replaces a scalar handle with an array. The handle resolves publicly and the authorized lookup returns no subscriptions.',
        },
      },
    },
  },
} as const satisfies CaseSuite
