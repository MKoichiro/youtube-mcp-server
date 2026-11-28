import type { CaseSuite } from '#test/cases/types'

/** Verify conversion of OS store read results into Google connection state. */
export const readAuthStoreStateSuite = {
  testFile: 'test/unit/auth/store/readAuthStoreState.test.ts',
  cases: {
    missingRecord: {
      id: 'unit.readAuthStoreState.missingRecord',
      title: 'returns a successful null for an absent record',
      condition: 'The store is accessible and the reader returns null.',
      expectedResult: 'The record is read once and the successful result contains null.',
    },
    storedState: {
      id: 'unit.readAuthStoreState.storedState',
      title: 'restores the recorded state',
      condition: 'The reader returns a valid JSON record.',
      expectedResult: 'The state is read once and returned with its stored values.',
      patterns: {
        configured: {
          label: 'configured without channels',
          condition: 'Only the client settings are registered.',
        },
        revoking: {
          label: 'revocation in progress',
          condition: 'One token remains to be revoked.',
        },
      },
    },
    selectionChanged: {
      id: 'unit.readAuthStoreState.selectionChanged',
      title: 'reads the latest selection on every request',
      condition: 'The selected channel changes between two calls using the same reader.',
      expectedResult: 'Each call reads once and returns the selection current at that call.',
    },
    accessFailure: {
      id: 'unit.readAuthStoreState.accessFailure',
      title: 'preserves the store access failure',
      condition: 'The record reader returns an access error.',
      expectedResult: 'Returns the identical access failure result after one read.',
      patterns: {
        locked: { label: 'locked store', condition: 'The reader reports a locked store.' },
        unavailable: {
          label: 'unavailable store',
          condition: 'The reader cannot access the store.',
        },
      },
    },
    invalidRecord: {
      id: 'unit.readAuthStoreState.invalidRecord',
      title: 'reports an invalid record after a successful store read',
      condition: 'The store supplies a string for an existing record.',
      expectedResult:
        'Returns AUTH_STORE_RECORD_INVALID (3207) with the invalid-state reason and no cause after one read.',
      patterns: {
        emptyText: {
          label: 'empty text',
          condition: 'The stored string is empty.',
          expectedResult:
            'Returns AUTH_STORE_RECORD_INVALID (3207) with the invalid-json reason and no cause after one read.',
        },
        jsonNull: { label: 'JSON null', condition: 'The JSON document contains the literal null.' },
        unknownSelection: {
          label: 'unknown selection',
          condition: 'The stored selection refers to an unregistered channel.',
        },
      },
    },
    unexpectedRejection: {
      id: 'unit.readAuthStoreState.unexpectedRejection',
      title: 'propagates an unexpected rejection from the reader',
      condition: 'The reader rejects with an exception.',
      expectedResult: 'Reading rejects with the original exception after one attempt.',
    },
  },
} as const satisfies CaseSuite
