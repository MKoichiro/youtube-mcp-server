import type { CaseSuite } from '#test/cases/types'

export const handleCheckMySubscriptionsSuite = {
  testFile: 'test/integration/tools/checkMySubscriptions/handleCheckMySubscriptions.test.ts',
  cases: {
    aliases: {
      id: 'integration.handleCheckMySubscriptions.aliases',
      title: 'shares a subscription across mixed aliases',
      condition:
        'The same channel is supplied by ID, handle and URL. A second channel appears first in the input.',
      expectedResult:
        'One public handle request and one authorized group cover all four references, preserving their input order.',
    },
    batch: {
      id: 'integration.handleCheckMySubscriptions.batch',
      title: 'uses the verified target count independently of page size',
      condition:
        'Subscribed and existing unsubscribed channels alternate. Both API responses reverse their respective rows.',
      expectedResult:
        'One authorized request carries all targets and one public lookup checks only the remaining IDs. The original order and registration IDs are preserved.',
      patterns: {
        full: { label: 'full batch', condition: 'Fifty inputs contain twenty-five subscriptions.' },
        short: { label: 'short batch', condition: 'Seven inputs contain four subscriptions.' },
      },
    },
    statuses: {
      id: 'integration.handleCheckMySubscriptions.statuses',
      title: 'checks only unmatched direct IDs',
      condition:
        'The selected channel subscribes to one of three direct IDs. Only one of the other channels exists.',
      expectedResult:
        'A single public request checks two IDs and the tool returns all three statuses with isError false.',
    },
    verified: {
      id: 'integration.handleCheckMySubscriptions.verified',
      title: 'reuses a channel verified by handle',
      condition: 'A handle also appears as a direct ID. No subscription matches.',
      expectedResult:
        'The verified absence needs only one handle and one subscription request, with no self lookup.',
    },
    failure: {
      id: 'integration.handleCheckMySubscriptions.failure',
      title: 'distinguishes normal misses from execution failures',
      condition: 'Four valid entries accompany a channel that cannot be resolved.',
      expectedResult: 'Each input retains its position and only a request failure sets isError.',
      patterns: {
        invalid: {
          label: 'invalid reference',
          condition: 'The fifth reference is a display name.',
        },
        empty: {
          label: 'normal miss',
          condition: 'The handle has no match.',
        },
        rejection: {
          label: 'HTTP rejection',
          condition: 'The handle is rejected with the same public error code as a miss.',
        },
      },
    },
    timeout: {
      id: 'integration.handleCheckMySubscriptions.timeout',
      title: 'preserves confirmed results when existence verification times out',
      condition:
        'A valid registration is followed by a timeout while checking two missing destinations.',
      expectedResult:
        'The tool reports isError true with the verified row and only the two affected IDs marked unknown.',
    },
    pages: {
      id: 'integration.handleCheckMySubscriptions.pages',
      title: 'keeps page tokens internal and uses the first available subscriber display',
      condition: 'The authorized lookup spans two pages in a different order from the inputs.',
      expectedResult:
        'Both requests use the same IDs and the continuation token is sent exactly once. The first subscriber in page order wins.',
    },
    limit: {
      id: 'integration.handleCheckMySubscriptions.limit',
      title: 'checks an item beyond the listing limit directly',
      condition:
        'The last visible page ends at item 1000 of 1500 reported subscriptions. A known subscription is outside this range.',
      expectedResult:
        'A single additional targeted lookup confirms the subscription without fetching another listing page.',
    },
  },
} as const satisfies CaseSuite
