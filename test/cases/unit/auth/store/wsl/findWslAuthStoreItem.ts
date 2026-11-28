import type { CaseSuite } from '#test/cases/types'

/** Check item lookup, match counts and locking the default WSL2 store again. */
export const findWslAuthStoreItemSuite = {
  testFile: 'test/unit/auth/store/wsl/findWslAuthStoreItem.test.ts',
  cases: {
    locationType: {
      id: 'unit.findWslAuthStoreItem.locationType',
      title: 'exposes the location type returned by a successful search',
      condition: 'TypeScript checks the exported location type against the search result.',
      expectedResult:
        'The application Result carries the location on success. Both path fields are required and only the item path can be null.',
    },
    single: {
      id: 'unit.findWslAuthStoreItem.single',
      title: 'locates an unlocked item within the selected collection',
      condition: 'The application and record attributes match one accessible item.',
      expectedResult:
        'Searches the selected collection using both fixed attributes, checks both lock properties and returns both paths.',
    },
    absent: {
      id: 'unit.findWslAuthStoreItem.absent',
      title: 'returns the collection for a missing record',
      condition: 'The collection is still unlocked after a successful search with zero matches.',
      expectedResult: 'Returns the selected collection with a null item path.',
    },
    resolution: {
      id: 'unit.findWslAuthStoreItem.resolution',
      title: 'propagates a failure resolving the collection',
      condition: 'The collection cannot be resolved.',
      expectedResult:
        'Returns the original AppError failure result without searching for any item.',
      patterns: {
        locked: { label: 'locked collection', condition: 'The collection is locked.' },
        unavailable: { label: 'unavailable collection', condition: 'The service is unavailable.' },
      },
    },
    relocked: {
      id: 'unit.findWslAuthStoreItem.relocked',
      title: 'reports a collection locked during the search',
      condition: 'The lock check after the search confirms the collection is locked.',
      expectedResult: 'Returns AUTH_STORE_LOCKED (3203) and stops before querying any item.',
      patterns: {
        noMatch: { label: 'empty result', condition: 'The search returns zero matches.' },
        match: { label: 'one match', condition: 'The search still returns an item path.' },
        failed: { label: 'query failed', condition: 'The search process fails.' },
      },
    },
    invalid: {
      id: 'unit.findWslAuthStoreItem.invalid',
      title: 'rejects a failed or invalid search of an unlocked collection',
      condition: 'The collection is confirmed unlocked after the search.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without querying an item or reporting a missing record.',
      patterns: {
        ambiguous: { label: 'ambiguous items', condition: 'Two distinct items match.' },
        root: { label: 'root object', condition: 'The match is the root object path.' },
        relative: { label: 'relative path', condition: 'An item path is relative.' },
        signature: {
          label: 'wrong signature',
          condition: 'The reply describes an array of strings.',
        },
        flat: {
          label: 'flat result',
          condition: 'The paths are missing the method reply wrapper.',
        },
        missing: {
          label: 'missing result',
          condition: 'The method reply contains no return value.',
        },
        malformed: { label: 'malformed JSON', condition: 'The command returns invalid JSON.' },
        rejected: { label: 'query failed', condition: 'The search command rejects.' },
      },
    },
    itemLocked: {
      id: 'unit.findWslAuthStoreItem.itemLocked',
      title: 'checks the lock on a matching item',
      condition: 'The collection remains unlocked but the only matching item is locked.',
      expectedResult:
        'Returns AUTH_STORE_LOCKED (3203) after reading the lock state of the matched item.',
    },
    propertyFailure: {
      id: 'unit.findWslAuthStoreItem.propertyFailure',
      title: 'rejects an unconfirmed lock state after a match',
      condition: 'The search succeeds but a lock property query fails.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) instead of an item location.',
      patterns: {
        collection: { label: 'collection query', condition: 'The collection lock query rejects.' },
        item: {
          label: 'item query',
          condition: 'The item disappears before its lock can be read.',
        },
      },
    },
  },
} as const satisfies CaseSuite
