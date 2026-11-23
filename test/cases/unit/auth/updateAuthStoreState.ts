import type { CaseSuite } from '#test/cases/types'

/** Google 連携状態の排他更新を検証するケース． */
export const updateAuthStoreStateSuite = {
  testFile: 'test/unit/auth/updateAuthStoreState.test.ts',
  cases: {
    publicTypes: {
      id: 'unit.updateAuthStoreState.publicTypes',
      title: 'exposes the write callback and store error types used by updates',
      condition: 'TypeScript checks the exported types against the lock and update signatures.',
      expectedResult: 'The writer accepts text, and updates preserve both store and change errors.',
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
      expectedResult: 'The change rejects the stale registration and no write occurs.',
    },
    lockFailure: {
      id: 'unit.updateAuthStoreState.lockFailure',
      title: 'forwards a failure to acquire exclusive access',
      condition: 'The backend reports that exclusive access is unavailable.',
      expectedResult: 'The change is never called and the access failure is returned.',
    },
    invalidCurrent: {
      id: 'unit.updateAuthStoreState.invalidCurrent',
      title: 'aborts an update when the current state cannot be read',
      condition: 'Reading the protected record fails or its contents cannot be decoded.',
      expectedResult: 'The original reason is returned without running the change or writing.',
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
      expectedResult: 'Returns invalid-state and does not write the proposed record.',
    },
    writeFailure: {
      id: 'unit.updateAuthStoreState.writeFailure',
      title: 'forwards a failed write of a valid change',
      condition: 'Saving the encoded revocation state fails.',
      expectedResult: 'Writes once and returns unavailable.',
    },
    unexpectedException: {
      id: 'unit.updateAuthStoreState.unexpectedException',
      title: 'preserves an unexpected change exception',
      condition: 'The change throws an unexpected exception.',
      expectedResult: 'The update rejects with the same exception and no write occurs.',
    },
  },
} as const satisfies CaseSuite
