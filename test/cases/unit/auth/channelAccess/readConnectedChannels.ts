import type { CaseSuite } from '#test/cases/types'

/** Channel IDs and selection available to the connected channel listing. */
export const readConnectedChannelsSuite = {
  testFile: 'test/unit/auth/channelAccess/readConnectedChannels.test.ts',
  cases: {
    registrationOrder: {
      id: 'unit.readConnectedChannels.registrationOrder',
      title: 'returns only registered IDs and the current selection on each read',
      condition: 'Two channels share a stored name. Selection changes between reads.',
      expectedResult:
        'Each call reads once and returns both IDs in registration order and the latest active ID without stored names or credentials.',
    },
    noRegistration: {
      id: 'unit.readConnectedChannels.noRegistration',
      title: 'returns an empty list when no channels are registered',
      condition: 'The store is accessible and has no channel registrations.',
      expectedResult: 'Returns an empty ID list and a null active channel ID.',
      patterns: {
        missing: { label: 'missing record', condition: 'The store has no record.' },
        empty: { label: 'empty registration list', condition: 'Only client settings remain.' },
      },
    },
    revoking: {
      id: 'unit.readConnectedChannels.revoking',
      title: 'blocks the listing while revocation is in progress',
      condition: 'The record contains refresh tokens pending revocation.',
      expectedResult: 'Returns AUTH_REVOCATION_IN_PROGRESS (3209) without channel data.',
    },
    storeFailure: {
      id: 'unit.readConnectedChannels.storeFailure',
      title: 'preserves the original store failure',
      condition: 'The reader cannot access the record.',
      expectedResult: 'Returns the identical failure result.',
      patterns: {
        locked: { label: 'locked store', condition: 'The reader reports AUTH_STORE_LOCKED.' },
        unavailable: {
          label: 'unavailable store',
          condition: 'The reader reports AUTH_STORE_UNAVAILABLE.',
        },
      },
    },
    invalidRecord: {
      id: 'unit.readConnectedChannels.invalidRecord',
      title: 'rejects a damaged record without returning channel IDs',
      condition: 'The stored record cannot be decoded as a valid state.',
      expectedResult: 'Returns AUTH_STORE_RECORD_INVALID (3207) with the invalid-state reason.',
      patterns: {
        syntax: {
          label: 'invalid JSON',
          condition: 'The stored JSON is incomplete.',
          expectedResult: 'Returns AUTH_STORE_RECORD_INVALID (3207) with the invalid-json reason.',
        },
        unknownChannel: {
          label: 'unknown selection',
          condition: 'The active channel ID is missing from the registrations.',
        },
        duplicate: {
          label: 'duplicate channel ID',
          condition: 'Two registrations have the same ID.',
        },
      },
    },
  },
} as const satisfies CaseSuite
