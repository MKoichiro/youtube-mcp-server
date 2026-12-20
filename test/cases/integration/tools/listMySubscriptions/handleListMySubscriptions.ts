import type { CaseSuite } from '#test/cases/types'

export const handleListMySubscriptionsSuite = {
  testFile: 'test/integration/tools/listMySubscriptions/handleListMySubscriptions.test.ts',
  cases: {
    continue: {
      id: 'integration.handleListMySubscriptions.continue',
      title: 'restores the settings on the next page',
      condition: 'A listing returns a token containing non-ASCII text and punctuation.',
      expectedResult:
        'Each call authorizes, reads and confirms once. Order, size and text settings survive and the token is used verbatim.',
      patterns: {
        defaults: {
          label: 'default settings',
          condition: 'The initial input is empty.',
          expectedResult: 'Both requests use relevance, size 50 and a 500-character limit.',
        },
        alphabet: {
          label: 'alphabetical',
          condition: 'A one-item page omits descriptions.',
          expectedResult: 'Both requests use alphabetical order with no description fields.',
        },
        activity: {
          label: 'activity',
          condition: 'The page size is ten and the text limit is two.',
          expectedResult:
            'Both requests use unread and both descriptions are shortened to two characters.',
        },
      },
    },
    subscriber: {
      id: 'integration.handleListMySubscriptions.subscriber',
      title: 'uses the first available subscriber display',
      condition:
        'The first row has only the subscriber ID and subsequent rows have different display information.',
      expectedResult:
        'The first available display fields appear once at the top level. Subscription order and destinations remain intact.',
    },
    limit: {
      id: 'integration.handleListMySubscriptions.limit',
      title: 'keeps the limit visible after one thousand subscriptions',
      condition:
        'YouTube reports 1,500 subscriptions, providing twenty pages of fifty with no continuation after page twenty.',
      expectedResult:
        'Every page indicates the exceeded limit. Exactly twenty calls return the first thousand items in order and the final cursor is null.',
    },
    rejection: {
      id: 'integration.handleListMySubscriptions.rejection',
      title: 'returns a rejected continuation as a cursor error',
      condition: 'The endpoint rejects an issued token with HTTP 400 and invalidPageToken.',
      expectedResult: 'The handler returns 2017 without data, retries or another selection check.',
    },
  },
} as const satisfies CaseSuite
