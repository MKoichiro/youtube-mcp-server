import type { CaseSuite } from '#test/cases/types'

/** Verify exclusive updates of the Google connection state. */
export const updateAuthStoreStateSuite = {
  testFile: 'test/unit/auth/store/updateAuthStoreState.test.ts',
  cases: {
    publicTypes: {
      id: 'unit.updateAuthStoreState.publicTypes',
      title: 'uses the shared write lock and application result types for updates',
      condition: 'TypeScript compares the update function with its expected signature.',
      expectedResult:
        'The update takes the shared lock and a state change returning an application Result, and resolves to Result<void>.',
    },
    firstRecord: {
      id: 'unit.updateAuthStoreState.firstRecord',
      title: 'waits for the first record to be stored before leaving the lock',
      condition: 'No previous record exists and the write waits for explicit completion.',
      expectedResult:
        'Reads under the lock, passes null to the change, writes the encoded state and waits for persistence.',
    },
    latestState: {
      id: 'unit.updateAuthStoreState.latestState',
      title: 'uses the latest protected state for an update',
      condition: 'Another operation starts revocation before the lock callback is entered.',
      expectedResult:
        'Returns the identical AUTH_REGISTRATION_CHANGED failure from the change and does not write.',
    },
    lockFailure: {
      id: 'unit.updateAuthStoreState.lockFailure',
      title: 'forwards a failure to acquire exclusive access',
      condition: 'The backend reports that exclusive access is unavailable.',
      expectedResult:
        'Returns the identical AUTH_STORE_UNAVAILABLE failure without calling the change.',
    },
    invalidCurrent: {
      id: 'unit.updateAuthStoreState.invalidCurrent',
      title: 'aborts an update when the current state cannot be read',
      condition: 'Reading the protected record fails or its contents cannot be decoded.',
      expectedResult:
        'Returns the read failure or AUTH_STORE_RECORD_INVALID (3207) with its decode reason without running the change or writing.',
      patterns: {
        locked: {
          label: 'locked store',
          condition: 'The reader returns a locked failure.',
        },
        malformed: {
          label: 'malformed JSON',
          condition: 'The reader returns an empty string.',
        },
        invalidState: {
          label: 'invalid stored state',
          condition: 'The stored document is the JSON literal null.',
        },
      },
    },
    unchanged: {
      id: 'unit.updateAuthStoreState.unchanged',
      title: 'skips a write when no update is needed',
      condition: 'The change accepts the current state and returns unchanged.',
      expectedResult: 'Returns success without writing.',
    },
    invalidNext: {
      id: 'unit.updateAuthStoreState.invalidNext',
      title: 'validates the proposed state before writing',
      condition: 'The change selects a channel outside the registration list.',
      expectedResult:
        'Returns AUTH_STORE_RECORD_INVALID (3207) with only the invalid-state reason and no cause, and skips the write.',
    },
    writeFailure: {
      id: 'unit.updateAuthStoreState.writeFailure',
      title: 'forwards a failed write of a valid change',
      condition: 'Saving the encoded revocation state fails.',
      expectedResult: 'Writes once and returns the identical AUTH_STORE_UNAVAILABLE failure.',
    },
    unexpectedException: {
      id: 'unit.updateAuthStoreState.unexpectedException',
      title: 'preserves an unexpected change exception',
      condition: 'The change throws an unexpected exception.',
      expectedResult: 'The update rejects with the same exception and no write occurs.',
    },
  },
} as const satisfies CaseSuite
