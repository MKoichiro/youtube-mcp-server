import type { CaseSuite } from '#test/cases/types'

/** Read authorization for the channel used by a list request from the latest store record. */
export const readActiveChannelAuthorizationSuite = {
  testFile: 'test/unit/auth/channelAccess/readActiveChannelAuthorization.test.ts',
  cases: {
    changeSelection: {
      id: 'unit.readActiveChannelAuthorization.changeSelection',
      title: 'reads only the selected authorization on each call',
      condition: 'Two channels are registered. Selection changes from the second to the first.',
      expectedResult:
        'Each call reads once and returns just the active ID, client settings and matching refresh token.',
    },
    replaceToken: {
      id: 'unit.readActiveChannelAuthorization.replaceToken',
      title: 'reads the replacement token for the same selected channel',
      condition: 'The active channel is authorized again and its saved refresh token changes.',
      expectedResult: 'Two reads return the old and new tokens for the same ID in that order.',
    },
    noRegistration: {
      id: 'unit.readActiveChannelAuthorization.noRegistration',
      title: 'returns the login command for the stored configuration',
      condition: 'There are no registered channels.',
      expectedResult: 'Returns AUTH_CONNECTION_REQUIRED (3201) with the matching login command.',
      patterns: {
        missing: { label: 'missing record', condition: 'The store has no record.' },
        empty: { label: 'empty registration list', condition: 'The client settings remain.' },
      },
    },
    revoking: {
      id: 'unit.readActiveChannelAuthorization.revoking',
      title: 'stops access during revocation',
      condition: 'The record contains refresh tokens pending revocation.',
      expectedResult: 'Returns AUTH_REVOCATION_IN_PROGRESS (3209) with empty params and no cause.',
    },
    storeFailure: {
      id: 'unit.readActiveChannelAuthorization.storeFailure',
      title: 'preserves the original store failure',
      condition: 'The reader reports that the record cannot be read.',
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
      id: 'unit.readActiveChannelAuthorization.invalidRecord',
      title: 'reports the reason for an invalid record',
      condition: 'The stored record cannot be decoded as a valid state.',
      expectedResult: 'Returns AUTH_STORE_RECORD_INVALID (3207) with the invalid-state reason.',
      patterns: {
        syntax: {
          label: 'invalid JSON',
          condition: 'The stored JSON is incomplete.',
          expectedResult: 'Returns AUTH_STORE_RECORD_INVALID (3207) with the invalid-json reason.',
        },
        unknownChannel: {
          label: 'unknown active channel',
          condition: 'The active ID does not match either registered channel.',
        },
      },
    },
  },
} as const satisfies CaseSuite
