import type { CaseSuite } from '#test/cases/types'

/** Verify local access suspension and store updates at the start of bulk disconnection. */
export const beginChannelRevocationSuite = {
  testFile: 'test/unit/auth/logout/beginChannelRevocation.test.ts',
  cases: {
    start: {
      id: 'unit.beginChannelRevocation.start',
      title: 'replaces all registrations with the latest distinct tokens and stops channel use',
      condition:
        'A token changes before the lock is acquired and two channels share another token.',
      expectedResult:
        'Saves the client settings, no active channel, and the distinct tokens in registration order.',
    },
    unchanged: {
      id: 'unit.beginChannelRevocation.unchanged',
      title: 'leaves a record with no new work untouched',
      condition: 'The locked read finds no registrations to move into revocation.',
      expectedResult: 'Returns success after reading without writing a record.',
      patterns: {
        missing: { label: 'missing record', condition: 'The store has no record.' },
        empty: {
          label: 'saved settings only',
          condition: 'A ready record has no registered channels.',
        },
        revoking: {
          label: 'revocation in progress',
          condition: 'A revoking record has only one token left.',
        },
      },
    },
    repeated: {
      id: 'unit.beginChannelRevocation.repeated',
      title: 'reads the saved record on a repeated start',
      condition: 'The same store is used to start revocation twice.',
      expectedResult: 'Both starts succeed and only the first writes the pending tokens.',
    },
    abortedBeforeStart: {
      id: 'unit.beginChannelRevocation.abortedBeforeStart',
      title: 'reports an interrupted logout without acquiring the lock',
      condition: 'The signal is already aborted when revocation is requested.',
      expectedResult:
        'Returns AUTH_LOGOUT_ABORTED (3232) without reading, writing or changing the registrations.',
    },
    abortedWhileWaiting: {
      id: 'unit.beginChannelRevocation.abortedWhileWaiting',
      title: 'preserves the registrations when logout is interrupted before saving',
      condition: 'The signal is aborted while a store operation is pending.',
      expectedResult: 'Returns AUTH_LOGOUT_ABORTED (3232) and leaves the ready record untouched.',
      patterns: {
        lock: {
          label: 'waiting for the lock',
          condition: 'The lock has been requested but its operation has not started.',
        },
        read: {
          label: 'waiting for the read',
          condition: 'The locked read has started but has not returned the record.',
        },
      },
    },
    storeFailure: {
      id: 'unit.beginChannelRevocation.storeFailure',
      title: 'returns the original store failure',
      condition: 'A credential store operation fails.',
      expectedResult:
        'Returns that failure without attempting later operations or replacing the record.',
      patterns: {
        lock: { label: 'lock', condition: 'The write lock cannot be acquired.' },
        read: { label: 'read', condition: 'The protected record cannot be read.' },
        write: { label: 'write', condition: 'The revoking record cannot be saved.' },
      },
    },
  },
} as const satisfies CaseSuite
