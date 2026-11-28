import type { CaseSuite } from '#test/cases/types'

/** Cover registration after identity verification, conflicting saves, interruption and store failures. */
export const saveLoginChannelSuite = {
  testFile: 'test/unit/auth/login/saveLoginChannel.test.ts',
  cases: {
    firstRegistration: {
      id: 'unit.saveLoginChannel.firstRegistration',
      title: 'selects the first registered channel',
      condition: 'The login identifies a channel without a display name.',
      expectedResult:
        'Persists the client and one registration with a null name and selects its ID.',
      patterns: {
        missing: {
          label: 'no record',
          condition: 'The store has no record.',
        },
        empty: {
          label: 'empty registration list',
          condition: 'The same client is saved with zero channels.',
        },
      },
    },
    append: {
      id: 'unit.saveLoginChannel.append',
      title: 'appends a new channel and retains the latest selection',
      condition: 'Another operation selected the second channel while consent was pending.',
      expectedResult:
        'Appends the third channel once, retaining both existing registrations and the second selection.',
    },
    reauthorize: {
      id: 'unit.saveLoginChannel.reauthorize',
      title: 'updates the matching registration in place',
      condition: 'The first channel is authorized again while the second channel is selected.',
      expectedResult:
        'Writes one record with the updated first channel in the original order and keeps the latest selection.',
      patterns: {
        rotate: {
          label: 'issued replacement',
          condition:
            'Google issues a replacement token and supplies no name. The saved name remains.',
        },
        rename: {
          label: 'verified saved token',
          condition:
            'The existing token was verified for the same channel and the display name changed.',
        },
      },
    },
    unchanged: {
      id: 'unit.saveLoginChannel.unchanged',
      title: 'skips an identical registration',
      condition:
        'The channel already has the supplied token, its name is unavailable, and the selection has changed.',
      expectedResult: 'Returns success without writing or changing the latest selection.',
      patterns: {
        issued: {
          label: 'issued token',
          condition: 'The issued value matches the saved value.',
        },
        verified: {
          label: 'verified token',
          condition: 'The verified value matches the saved value.',
        },
      },
    },
    tokenMismatch: {
      id: 'unit.saveLoginChannel.tokenMismatch',
      title: 'rejects a token that does not belong to the target registration',
      condition: 'Two distinct channels already have saved tokens.',
      expectedResult:
        'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211) with empty params and no cause, and leaves the saved record intact.',
      patterns: {
        unregistered: {
          label: 'unregistered channel',
          condition: 'An existing-token result names a new channel.',
        },
        stale: {
          label: 'stale value',
          condition: 'The value claimed as verified differs from the token saved for this ID.',
        },
        otherExisting: {
          label: 'another verified token',
          condition: 'The verified value belongs to a different registered channel.',
        },
        otherIssued: {
          label: 'issued value in use',
          condition: 'A new channel presents an issued value held by a different channel.',
        },
      },
    },
    changed: {
      id: 'unit.saveLoginChannel.changed',
      title: 'rejects registration changes during consent',
      condition: 'The locked snapshot or supplied client config differs from the login snapshot.',
      expectedResult:
        'Returns AUTH_REGISTRATION_CHANGED (3210) with empty params and no cause, preserving the current record.',
      patterns: {
        created: {
          label: 'record created',
          condition: 'An empty record was created since login began.',
        },
        removed: {
          label: 'record removed',
          condition: 'The original record disappeared.',
        },
        addedChannel: {
          label: 'channel added',
          condition: 'Another channel was registered during consent.',
        },
        changedToken: {
          label: 'token replaced',
          condition: 'The token for a different registered channel changed.',
        },
        changedConfig: {
          label: 'saved client changed',
          condition:
            'The locked record and supplied credentials agree, but the secret changed since login began.',
        },
        differentClient: {
          label: 'different client used',
          condition: 'The saved state is unchanged but the login used another client ID.',
        },
      },
    },
    revoking: {
      id: 'unit.saveLoginChannel.revoking',
      title: 'refuses to register during revocation',
      condition: 'At least one snapshot records pending revocation.',
      expectedResult:
        'Returns AUTH_REVOCATION_IN_PROGRESS (3209) with empty params and no cause, preserving the latest record.',
      patterns: {
        initial: {
          label: 'revocation at start',
          condition: 'Only the snapshot taken at login start is revoking.',
        },
        current: {
          label: 'revocation at save',
          condition: 'Only the locked snapshot is revoking.',
        },
      },
    },
    alreadyAborted: {
      id: 'unit.saveLoginChannel.alreadyAborted',
      title: 'skips the lock after cancellation',
      condition: 'The signal is aborted before saving starts.',
      expectedResult:
        'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause, without requesting a write lock.',
    },
    abortDuringRead: {
      id: 'unit.saveLoginChannel.abortDuringRead',
      title: 'honors cancellation before updating the locked record',
      condition: 'The signal is aborted while reading the latest registration.',
      expectedResult:
        'Returns AUTH_LOGIN_ABORTED (3208) with empty params and no cause, preserving the record without writing.',
    },
    readFailure: {
      id: 'unit.saveLoginChannel.readFailure',
      title: 'preserves a store read or decode failure',
      condition: 'The locked reader fails or returns an invalid record.',
      expectedResult:
        'Returns the identical read failure or AUTH_STORE_RECORD_INVALID (3207) with its decode reason, without writing.',
      patterns: {
        locked: {
          label: 'locked store',
          condition: 'The reader reports a locked store.',
        },
        invalidJson: {
          label: 'invalid JSON',
          condition: 'The reader returns incomplete JSON.',
        },
        invalidState: {
          label: 'invalid state',
          condition: 'The reader returns an object missing the required state fields.',
        },
      },
    },
    writeFailure: {
      id: 'unit.saveLoginChannel.writeFailure',
      title: 'propagates a failed registration write',
      condition: 'The store rejects the write adding a third channel.',
      expectedResult:
        'Returns the identical AUTH_STORE_UNAVAILABLE failure after one write attempt and retains the original record.',
    },
  },
} as const satisfies CaseSuite
