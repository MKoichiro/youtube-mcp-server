import type { CaseSuite } from '#test/cases/types'

/** Verify that the channel used for a list request is still selected before returning the page. */
export const confirmActiveChannelSuite = {
  testFile: 'test/unit/auth/channelAccess/confirmActiveChannel.test.ts',
  cases: {
    switchChannel: {
      id: 'unit.confirmActiveChannel.switchChannel',
      title: 'reads the current selection for every check',
      condition:
        'The expected channel stays registered but another channel is selected before the second check.',
      expectedResult:
        'The first check succeeds with no value. The second fails with AUTH_REGISTRATION_CHANGED (3210). Each check reads the store once.',
    },
    revoking: {
      id: 'unit.confirmActiveChannel.revoking',
      title: 'reports revocation in progress',
      condition: 'At confirmation time the store contains a pending revocation.',
      expectedResult: 'Returns AUTH_REVOCATION_IN_PROGRESS (3209).',
    },
    noRegistration: {
      id: 'unit.confirmActiveChannel.noRegistration',
      title: 'returns the login command when no channel is registered',
      condition: 'There is no active channel when the page is ready.',
      expectedResult:
        'Returns AUTH_CONNECTION_REQUIRED (3201) with the login command for that state.',
      patterns: {
        empty: {
          label: 'empty record',
          condition: 'All channels were removed and the client settings remain.',
        },
        missing: { label: 'missing record', condition: 'The store has no saved record.' },
      },
    },
    storeFailure: {
      id: 'unit.confirmActiveChannel.storeFailure',
      title: 'preserves a store failure',
      condition: 'The store is locked at confirmation time.',
      expectedResult: 'Returns the identical AUTH_STORE_LOCKED failure.',
    },
    cancelBeforeRead: {
      id: 'unit.confirmActiveChannel.cancelBeforeRead',
      title: 'honors cancellation before reading the store',
      condition: 'The signal is already aborted.',
      expectedResult: 'Rejects with the original reason without reading the store.',
    },
    cancelDuringRead: {
      id: 'unit.confirmActiveChannel.cancelDuringRead',
      title: 'gives cancellation priority over the store result',
      condition: 'The request is cancelled during the read.',
      expectedResult: 'Reads once and rejects with the original reason.',
      patterns: {
        selected: {
          label: 'expected channel',
          condition: 'The read returns the expected selection.',
        },
        locked: { label: 'locked store', condition: 'The read returns AUTH_STORE_LOCKED.' },
      },
    },
  },
} as const satisfies CaseSuite
