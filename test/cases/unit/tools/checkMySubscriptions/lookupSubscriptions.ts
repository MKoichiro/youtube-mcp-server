import type { CaseSuite } from '#test/cases/types'

export const lookupSubscriptionsSuite = {
  testFile: 'test/unit/tools/checkMySubscriptions/lookupSubscriptions.test.ts',
  cases: {
    split: {
      id: 'unit.lookupSubscriptions.split',
      title: 'sends distinct targets in stable groups',
      condition: 'An internal group size is applied to IDs in first-seen order.',
      expectedResult:
        'Only the expected groups are sent. Every completed miss is a candidate for checking existence.',
      patterns: {
        empty: {
          label: 'no targets',
          condition: 'There are no resolved IDs.',
        },
        below: {
          label: 'below boundary',
          condition: 'One target is sent with size two.',
        },
        exact: {
          label: 'at boundary',
          condition: 'Two targets are sent with size two.',
        },
        above: {
          label: 'above boundary',
          condition: 'Three targets are sent with size two.',
        },
        remainder: {
          label: 'multiple groups',
          condition: 'Five targets are sent with size two.',
        },
        maximum: {
          label: 'verified default',
          condition: 'All fifty IDs use the default group size.',
        },
      },
    },
    guard: {
      id: 'unit.lookupSubscriptions.guard',
      title: 'rejects invalid grouping before sending',
      condition: 'The grouping parameters violate the internal contract.',
      expectedResult: 'A range error is raised without any page requests.',
      patterns: {
        zero: {
          label: 'zero',
          condition: 'The size is zero.',
        },
        large: {
          label: 'over fifty',
          condition: 'The size exceeds the verified maximum.',
        },
        fraction: {
          label: 'fraction',
          condition: 'The size is not an integer.',
        },
        duplicate: {
          label: 'duplicate',
          condition: 'The same ID would be sent in distinct groups.',
        },
      },
    },
    complete: {
      id: 'unit.lookupSubscriptions.complete',
      title: 'combines all pages in API order',
      condition: 'A later page returns a second registration and omits the total.',
      expectedResult:
        'The first total is respected. The remaining target is a candidate only after the final page.',
    },
    incomplete: {
      id: 'unit.lookupSubscriptions.incomplete',
      title: 'retains verified subscriptions on an incomplete sequence',
      condition: 'The first page identifies a valid subscription and another target remains.',
      expectedResult:
        'Confirmed rows survive, the remaining target gets the cause, and the next independent group completes without a retry.',
      patterns: {
        timeout: {
          label: 'timeout',
          condition: 'The second request times out.',
        },
        network: {
          label: 'network failure',
          condition: 'The second request fails in transit.',
        },
        cycle: {
          label: 'repeated token',
          condition: 'Two nonempty pages return the same token.',
        },
        noProgress: {
          label: 'empty continuation',
          condition: 'An empty intermediate page provides a new token.',
        },
        invalidOnly: {
          label: 'no valid progress',
          condition: 'The page only adds a malformed identified row and a next token.',
        },
        total: {
          label: 'final total',
          condition: 'A reported total exceeds the number of returned rows.',
        },
        changed: {
          label: 'total changes',
          condition: 'Two pages give conflicting totals.',
        },
        excess: {
          label: 'impossible total',
          condition: 'The first page reports more subscriptions than requested channels.',
        },
        under: {
          label: 'total too low',
          condition: 'The first page reports fewer subscriptions than it supplies.',
        },
      },
    },
    ambiguous: {
      id: 'unit.lookupSubscriptions.ambiguous',
      title: 'invalidates the whole ambiguous group',
      condition: 'A valid first page is followed by an untrustworthy mapping.',
      expectedResult: 'All IDs in this group get 3006, and a later independent group succeeds.',
      patterns: {
        foreign: {
          label: 'unexpected target',
          condition: 'The next destination was not requested in this group.',
        },
        repeated: {
          label: 'duplicate destination',
          condition: 'The same destination occurs on both pages.',
        },
        unidentified: {
          label: 'unknown destination',
          condition: 'A row on the next page lacks its destination.',
        },
      },
    },
    identified: {
      id: 'unit.lookupSubscriptions.identified',
      title: 'isolates an invalid row with a known destination',
      condition: 'One subscription lacks an ID but its destination is valid.',
      expectedResult:
        'The malformed row gets 3006, the verified subscription remains, and a genuinely absent ID remains eligible.',
    },
    identity: {
      id: 'unit.lookupSubscriptions.identity',
      title: 'stops all groups on a different subscriber',
      condition: 'Another subscriber appears after a successful group.',
      expectedResult: 'The call returns 3211 with no data and does not start the remaining group.',
    },
    abort: {
      id: 'unit.lookupSubscriptions.abort',
      title: 'stops before further work after cancellation',
      condition: 'A pending request completes after the caller has cancelled.',
      expectedResult: 'The abort reason wins and no more pages or groups start.',
    },
  },
} as const satisfies CaseSuite
