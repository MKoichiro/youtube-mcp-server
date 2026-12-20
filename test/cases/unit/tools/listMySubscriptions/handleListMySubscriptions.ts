import type { CaseSuite } from '#test/cases/types'

export const handleListMySubscriptionsSuite = {
  testFile: 'test/unit/tools/listMySubscriptions/handleListMySubscriptions.test.ts',
  cases: {
    empty: {
      id: 'unit.handleListMySubscriptions.empty',
      title: 'returns a verified empty page',
      condition: 'A read grant is available but the selected channel has no subscriptions.',
      expectedResult:
        'The channel ID remains with a null subscriber, an empty array and no cursor. A single subscription request is followed by a selection check.',
    },
    limit: {
      id: 'unit.handleListMySubscriptions.limit',
      title: 'separates the listing limit from the next token',
      condition: 'The same page is returned with and without a continuation.',
      expectedResult:
        'The token alone determines the cursor. The limit flag follows the reported total. Unknown counts remain null and all page keys are required.',
      patterns: {
        unknown: {
          label: 'no counts',
          condition: 'Both counts are missing.',
        },
        missing: {
          label: 'unknown total',
          condition: 'Only the page count is present.',
        },
        below: {
          label: '999',
          condition: 'The total is below the limit.',
        },
        exact: {
          label: '1000',
          condition: 'The total equals the limit.',
        },
        over: {
          label: '1001',
          condition: 'The total exceeds the limit.',
        },
      },
    },
    cursor: {
      id: 'unit.handleListMySubscriptions.cursor',
      title: 'rejects malformed cursors locally',
      condition: 'The supplied cursor cannot be restored.',
      expectedResult: 'The handler returns 2017 without authorization or a listing request.',
      patterns: {
        invalid: {
          label: 'alphabet',
          condition: 'The encoding is invalid.',
        },
        version: {
          label: 'version',
          condition: 'The version is unsupported.',
        },
        other: {
          label: 'tool',
          condition: 'The cursor names a different tool.',
        },
      },
    },
    channel: {
      id: 'unit.handleListMySubscriptions.channel',
      title: 'binds a cursor to its original channel',
      condition: 'A different channel is now selected.',
      expectedResult:
        'Read access is obtained once but the handler returns 2017 without fetching a page.',
    },
    disconnected: {
      id: 'unit.handleListMySubscriptions.disconnected',
      title: 'distinguishes a missing connection from an empty page',
      condition: 'Read authorization fails with 3201.',
      expectedResult: 'The failure is preserved and there is no listing or selection check.',
    },
    failed: {
      id: 'unit.handleListMySubscriptions.failed',
      title: 'discards an incomplete page',
      condition: 'A request fails or a response contains an invalid row.',
      expectedResult:
        'The handler returns the relevant failure without page data or additional calls.',
      patterns: {
        owner: {
          label: 'identity',
          condition: 'A later row names another subscriber.',
          expectedResult: 'The whole result is discarded with 3211.',
        },
        page: {
          label: 'unknown destination',
          condition: 'A later row cannot be matched.',
          expectedResult: 'The page fails with 3006.',
        },
        row: {
          label: 'invalid registration',
          condition: 'Another identified row has no subscription ID.',
          expectedResult: 'The page fails with 3006.',
        },
        request: {
          label: 'network',
          condition: 'The request fails.',
          expectedResult: 'The handler returns 3002.',
        },
      },
    },
    confirm: {
      id: 'unit.handleListMySubscriptions.confirm',
      title: 'discards a page when final verification fails',
      condition: 'An authorized page is available.',
      expectedResult: 'The final selection failure replaces all data.',
      patterns: {
        empty: {
          label: 'empty page',
          condition: 'Selection changes while retrieving an empty page.',
        },
        switch: {
          label: 'nonempty page',
          condition: 'Selection changes during a populated page.',
        },
        store: {
          label: 'store unavailable',
          condition: 'The store cannot be read.',
        },
      },
    },
    abort: {
      id: 'unit.handleListMySubscriptions.abort',
      title: 'prioritizes cancellation',
      condition: 'The request is cancelled during an asynchronous step.',
      expectedResult: "The handler rejects with the caller's reason and starts no subsequent step.",
      patterns: {
        provider: {
          label: 'client',
          condition: 'Authorization finishes during cancellation.',
        },
        response: {
          label: 'read',
          condition: 'The read fails during cancellation.',
        },
        confirm: {
          label: 'selection',
          condition: 'The selection check succeeds during cancellation.',
        },
      },
    },
  },
} as const satisfies CaseSuite
