import type { CaseSuite } from '#test/cases/types'

/** Check when the channel ID selected at the terminal can be saved against the latest store state. */
export const saveActiveChannelSuite = {
  testFile: 'test/unit/auth/channelSelection/saveActiveChannel.test.ts',
  cases: {
    switch: {
      id: 'unit.saveActiveChannel.switch',
      title: 'switches only the active ID in the latest record',
      condition:
        'The chosen channel has the same name as another channel, and its token changes before the lock is acquired.',
      expectedResult:
        'Writes the latest registrations and client settings with only the active ID changed.',
    },
    alreadyActive: {
      id: 'unit.saveActiveChannel.alreadyActive',
      title: 'accepts the current selection without writing',
      condition: 'The chosen channel is already active under the lock.',
      expectedResult: 'Returns success without writing the record.',
    },
    noRegistration: {
      id: 'unit.saveActiveChannel.noRegistration',
      title: 'reports the login command when no registration is available',
      condition: 'The locked read finds no registered channels.',
      expectedResult:
        'Returns AUTH_CONNECTION_REQUIRED (3201) with the matching login command and skips the write.',
      patterns: {
        missing: { label: 'missing record', condition: 'The record has never been created.' },
        empty: {
          label: 'saved settings',
          condition: 'The settings exist without channel registrations.',
        },
      },
    },
    revoking: {
      id: 'unit.saveActiveChannel.revoking',
      title: 'refuses a switch during revocation',
      condition: 'The record is revoking when the lock is acquired.',
      expectedResult: 'Returns AUTH_REVOCATION_IN_PROGRESS (3209) without a write.',
    },
    removed: {
      id: 'unit.saveActiveChannel.removed',
      title: 'rejects a selection that is no longer registered',
      condition: 'The chosen ID has disappeared while another channel is still registered.',
      expectedResult: 'Returns AUTH_REGISTRATION_CHANGED (3210) without a write.',
    },
    interrupted: {
      id: 'unit.saveActiveChannel.interrupted',
      title: 'does not save an interrupted selection',
      condition: 'The selection signal is aborted before the state change.',
      expectedResult: 'Returns AUTH_CHANNEL_SELECTION_ABORTED (3230) without writing.',
      patterns: {
        beforeLock: {
          label: 'before lock',
          condition: 'The signal is aborted before the call, so the lock is never requested.',
        },
        duringRead: {
          label: 'during read',
          condition: 'The signal is aborted while the locked read is in progress.',
        },
      },
    },
    storeFailure: {
      id: 'unit.saveActiveChannel.storeFailure',
      title: 'forwards the original store failure',
      condition: 'One of the store operations fails.',
      expectedResult: 'Returns the same failure and skips any remaining operations.',
      patterns: {
        lock: { label: 'lock', condition: 'The write lock cannot be acquired.' },
        read: { label: 'read', condition: 'The locked read fails.' },
        write: { label: 'write', condition: 'The write of the selected ID fails.' },
      },
    },
  },
} as const satisfies CaseSuite
