import type { CaseSuite } from '#test/cases/types'

export const parseSubscriptionsPageSuite = {
  testFile: 'test/unit/youtubeDataApi/subscriptions/parseSubscriptionsPage.test.ts',
  cases: {
    roles: {
      id: 'unit.parseSubscriptionsPage.roles',
      title: 'distinguishes each identity',
      condition:
        'Two subscriptions identify their subscriber in different snippets. One icon has no width.',
      expectedResult:
        'The page preserves order, target IDs, registration IDs and unknown dimensions. Missing page size stays null.',
    },
    identity: {
      id: 'unit.parseSubscriptionsPage.identity',
      title: 'prioritizes a different subscriber',
      condition: 'At least one subscriber ID differs from the selected channel.',
      expectedResult: 'The entire page fails with 3211 and no data.',
      patterns: {
        subscriber: {
          label: 'subscriber snippet',
          condition: 'Only the subscriber snippet disagrees.',
        },
        source: {
          label: 'main snippet',
          condition: 'Only the main snippet disagrees.',
        },
        earlier: {
          label: 'earlier invalid data',
          condition: 'Invalid rows precede the mismatch and the total is invalid.',
        },
        sibling: {
          label: 'invalid sibling',
          condition: 'A malformed ID accompanies a different subscriber ID.',
        },
      },
    },
    empty: {
      id: 'unit.parseSubscriptionsPage.empty',
      title: 'accepts a complete empty response',
      condition: 'The response has no registrations.',
      expectedResult:
        'No rows or continuation are returned. Only the supplied counts are present as numbers.',
      patterns: {
        array: {
          label: 'empty array',
          condition: 'The response explicitly contains no items.',
        },
        omitted: {
          label: 'zero total',
          condition: 'Items are absent with a total of zero.',
        },
        counts: {
          label: 'page count',
          condition: 'Only the current count is known.',
        },
      },
    },
    page: {
      id: 'unit.parseSubscriptionsPage.page',
      title: 'rejects an ambiguous page',
      condition: 'The response cannot be interpreted as a page of subscriptions.',
      expectedResult: 'The result is error 3006 without a partial page.',
      patterns: {
        missing: {
          label: 'no data',
          condition: 'Both rows and counts are absent.',
        },
        positive: {
          label: 'positive total',
          condition: 'Rows are missing despite a positive total.',
        },
        more: {
          label: 'next token',
          condition: 'A zero total without rows has a continuation.',
        },
        nullItems: {
          label: 'null rows',
          condition: 'The list is null.',
        },
        token: {
          label: 'empty token',
          condition: 'A supplied token is empty.',
        },
        negative: {
          label: 'negative total',
          condition: 'The reported total is negative.',
        },
        fraction: {
          label: 'fraction',
          condition: 'The page count is fractional.',
        },
        kind: {
          label: 'wrong type',
          condition: 'The target is a video.',
        },
        target: {
          label: 'invalid target',
          condition: 'A destination ID is malformed.',
        },
        badRow: {
          label: 'missing target',
          condition: 'One row is null.',
        },
      },
    },
    row: {
      id: 'unit.parseSubscriptionsPage.row',
      title: 'keeps the error with its destination',
      condition: 'An identified row contains invalid registration data.',
      expectedResult:
        'The affected channel retains 3006 without data and the other subscription succeeds.',
      patterns: {
        owner: {
          label: 'unknown subscriber',
          condition: 'Both subscriber IDs are missing.',
        },
        type: {
          label: 'wrong ID type',
          condition: 'One subscriber ID is numeric.',
        },
        id: {
          label: 'registration ID',
          condition: 'The subscription ID is empty.',
        },
        published: {
          label: 'timestamp',
          condition: 'The timestamp lacks a time zone.',
        },
        icon: {
          label: 'icon',
          condition: 'The subscriber icon URL is empty.',
        },
        items: {
          label: 'negative count',
          condition: 'The approximate content count is negative.',
        },
        newItems: {
          label: 'string count',
          condition: 'The new content value is a string.',
        },
        description: {
          label: 'invalid text',
          condition: 'The requested description is a boolean.',
        },
      },
    },
    ignored: {
      id: 'unit.parseSubscriptionsPage.ignored',
      title: 'drops descriptions excluded by the request',
      condition: 'Both snippets contain malformed descriptions when text is disabled.',
      expectedResult: 'Neither description is validated or retained and the title remains.',
    },
  },
} as const satisfies CaseSuite
