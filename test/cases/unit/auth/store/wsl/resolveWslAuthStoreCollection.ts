import type { CaseSuite } from '#test/cases/types'

/** Identify the default WSL2 collection and check its lock state at access time. */
export const resolveWslAuthStoreCollectionSuite = {
  testFile: 'test/unit/auth/store/wsl/resolveWslAuthStoreCollection.test.ts',
  cases: {
    currentState: {
      id: 'unit.resolveWslAuthStoreCollection.currentState',
      title: 'checks the default collection and its lock state on each request',
      condition: 'The same collection is initially unlocked and then locked.',
      expectedResult:
        'Returns the collection path first and AUTH_STORE_LOCKED (3203) on the next call. Both requests query only the default alias and its lock property.',
    },
    unsupported: {
      id: 'unit.resolveWslAuthStoreCollection.unsupported',
      title: 'rejects an unsupported platform',
      condition: 'The process is running on Windows.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without starting a child process.',
    },
    alias: {
      id: 'unit.resolveWslAuthStoreCollection.alias',
      title: 'rejects a missing collection or an invalid alias reply',
      condition: 'The alias query does not identify a single named collection.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) before querying the lock property.',
      patterns: {
        unset: { label: 'unset alias', condition: 'The service returns the root object path.' },
        empty: { label: 'no value', condition: 'The reply contains an empty array.' },
        multiple: { label: 'extra value', condition: 'The reply contains two paths.' },
        relative: { label: 'relative path', condition: 'The path is relative.' },
        malformedPath: {
          label: 'invalid components',
          condition: 'The path contains an empty component.',
        },
        signature: { label: 'incorrect signature', condition: 'The signature describes a string.' },
        malformedJson: { label: 'malformed JSON', condition: 'The output is incomplete JSON.' },
      },
    },
    lockProperty: {
      id: 'unit.resolveWslAuthStoreCollection.lockProperty',
      title: 'rejects a malformed lock property',
      condition: 'The default collection is identified but the lock reply is invalid.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without treating the collection as unlocked.',
      patterns: {
        signature: { label: 'incorrect signature', condition: 'The signature describes a string.' },
        wrapped: { label: 'wrapped boolean', condition: 'The boolean is inside an array.' },
        string: { label: 'string value', condition: 'The value is the string false.' },
        missing: { label: 'missing value', condition: 'The data field is absent.' },
        malformedJson: { label: 'malformed JSON', condition: 'The output is not JSON.' },
      },
    },
    queryFailure: {
      id: 'unit.resolveWslAuthStoreCollection.queryFailure',
      title: 'handles a failed metadata query',
      condition: 'The child process rejects a metadata query.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) and stops after the failed query.',
      patterns: {
        alias: { label: 'alias query', condition: 'The first command fails.' },
        property: { label: 'lock query', condition: 'The second command fails.' },
      },
    },
  },
} as const satisfies CaseSuite
