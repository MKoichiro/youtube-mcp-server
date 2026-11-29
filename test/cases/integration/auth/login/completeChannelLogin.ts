import type { CaseSuite } from '#test/cases/types'

/** Trace code exchange through channel registration and check the result and store updates. */
export const completeChannelLoginSuite = {
  testFile: 'test/integration/auth/login/completeChannelLogin.test.ts',
  cases: {
    issued: {
      id: 'integration.completeChannelLogin.issued',
      title: 'stores the channel identified by the code exchange',
      condition:
        'The callback returns a code for the prepared consent request and Google grants write access and issues a refresh token.',
      expectedResult:
        'Exchanges the code with the original verifier and redirect URI, sends the issued access token to channels.list and saves the confirmed ID and name under the lock.',
      patterns: {
        first: {
          label: 'first registration',
          condition: 'No record exists.',
          expectedResult: 'Returns the channel and selects it on the first write.',
        },
        additional: {
          label: 'additional registration',
          condition: 'The active channel was switched during consent.',
          expectedResult: 'Appends the channel and keeps the selection made during consent.',
        },
      },
    },

    exchangeAccess: {
      id: 'integration.completeChannelLogin.exchangeAccess',
      title: 'rejects insufficient access from the code exchange before looking up a channel',
      condition:
        'Google reports insufficient access in the exchange response or in a separate access token lookup.',
      expectedResult:
        'Calls only the token endpoint and the optional token information endpoint. Returns the access error without acquiring the store lock or modifying any registration.',
      patterns: {
        firstReported: {
          label: 'new login, reported read scope',
          condition: 'The first code exchange issues a refresh token but reports only read access.',
          expectedResult: 'Returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233).',
        },
        firstLookup: {
          label: 'new login, read scope from lookup',
          condition:
            'The first code exchange issues a refresh token and omits scopes. Lookup confirms only read access.',
          expectedResult: 'Returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233).',
        },
        existingReported: {
          label: 'existing login, reported read scope',
          condition:
            'Consent with an existing registration issues a refresh token but reports only read access.',
          expectedResult:
            'Returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233) and leaves the saved token intact.',
        },
        existingLookup: {
          label: 'existing login, read scope from lookup',
          condition:
            'Consent with an existing registration omits scopes and the refresh token. Lookup confirms only read access.',
          expectedResult:
            'Returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233) without refreshing the saved token.',
        },
        unsupportedLookup: {
          label: 'no YouTube scope from lookup',
          condition: 'The exchange omits scopes and the lookup returns only the email scope.',
          expectedResult: 'Returns AUTH_SCOPE_NOT_GRANTED (3227).',
        },
      },
    },
    storedGrantReadOnly: {
      id: 'integration.completeChannelLogin.storedGrantReadOnly',
      title: 'checks write access again when reusing an existing grant',
      condition:
        'The exchange grants write access but issues no refresh token. Refreshing the existing grant identifies the correct channel and confirms only read access.',
      expectedResult:
        'Returns AUTH_WRITE_SCOPE_NOT_GRANTED (3233) without final registration. Keeps the previous channel name and selection.',
      patterns: {
        unchanged: {
          label: 'unchanged refresh token',
          condition: 'Google omits the refresh token during refresh.',
          expectedResult: 'The existing registration is untouched.',
        },
        rotated: {
          label: 'rotated refresh token',
          condition: 'Google issues a replacement for the verified channel.',
          expectedResult: 'Saves only the replacement token.',
        },
      },
    },
    reauthorize: {
      id: 'integration.completeChannelLogin.reauthorize',
      title: 'uses the confirmed channel ID to verify its saved token',
      condition:
        'The code exchange and the stored grant both allow writes. The exchange omits the refresh token, the first lookup omits the channel name and a different channel is active.',
      expectedResult:
        'Reads under the lock after the code exchange and first channel lookup, then refreshes and verifies the target. Final registration rereads under a second lock and returns a null name without rewriting the channel or changing the selection.',
    },

    rotate: {
      id: 'integration.completeChannelLogin.rotate',
      title: 'preserves a verified rotation before updating the registration',
      condition:
        'The refresh token for an inactive channel rotates and the code exchange identifies a new display name.',
      expectedResult:
        'After verifying the channel, saves only its replacement token. A second write saves the name from consent and keeps the original channel selected.',
    },
    cancelRotation: {
      id: 'integration.completeChannelLogin.cancelRotation',
      title: 'finishes verifying and saving a rotation before reporting cancellation',
      condition: 'The old refresh token is exchanged for a replacement and login is cancelled.',
      expectedResult:
        'The refreshed access token identifies the same channel before the only write. Returns AUTH_LOGIN_ABORTED (3208) and keeps the old display name.',
      patterns: {
        refresh: {
          label: 'during token refresh',
          condition: 'The login is cancelled as Google returns the replacement.',
        },
        verify: {
          label: 'during channel verification',
          condition: 'The login is cancelled during the second channel lookup.',
        },
      },
    },
    unverifiedRotation: {
      id: 'integration.completeChannelLogin.unverifiedRotation',
      title:
        'leaves the store intact when a replacement cannot be associated with its registration',
      condition: 'A replacement refresh token is returned for an existing registration.',
      expectedResult:
        'Checks the refreshed channel and returns its failure or a token mismatch before writing anything.',
      patterns: {
        mismatch: {
          label: 'different channel',
          condition: 'The refreshed token identifies a different channel.',
          expectedResult: 'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211).',
        },
        collision: {
          label: 'token collision',
          condition:
            'The refreshed channel matches but the replacement is already registered to another channel.',
          expectedResult: 'Returns AUTH_CHANNEL_TOKEN_MISMATCH (3211).',
        },
        missing: {
          label: 'unconfirmed channel',
          condition: 'The refreshed token identifies no channel.',
          expectedResult: 'Returns AUTH_CHANNEL_UNCONFIRMED (3205).',
        },
      },
    },
    beforeRefreshConflict: {
      id: 'integration.completeChannelLogin.beforeRefreshConflict',
      title: 'rechecks the saved registration before refreshing',
      condition: 'Another operation updated the target refresh token since consent started.',
      expectedResult:
        'Returns AUTH_REGISTRATION_CHANGED (3210) before the HTTP refresh and leaves the concurrent change intact.',
    },
    afterRotation: {
      id: 'integration.completeChannelLogin.afterRotation',
      title: 'rechecks the latest record at final registration after preserving the token',
      condition:
        'Another operation changes the record between the rotation and registration locks.',
      expectedResult:
        'Final registration considers the new selection and all current registrations.',
      patterns: {
        conflict: {
          label: 'changed registration',
          condition: 'Another channel was renamed.',
          expectedResult:
            'Returns AUTH_REGISTRATION_CHANGED (3210), keeping the replacement and the concurrent rename.',
        },
        selection: {
          label: 'changed selection',
          condition: 'The active selection changed.',
          expectedResult:
            'Finishes registration with the name from consent and keeps the latest selection.',
        },
      },
    },
    rotationWriteFailure: {
      id: 'integration.completeChannelLogin.rotationWriteFailure',
      title: 'propagates a store failure at the write that failed',
      condition: 'The channel and replacement have been verified but one store write fails.',
      expectedResult: 'Returns the original failure and preserves the last successful record.',
      patterns: {
        preservation: {
          label: 'replacement write',
          condition: 'Writing the verified replacement fails.',
          expectedResult: 'The old registration is intact and final registration does not run.',
        },
        registration: {
          label: 'registration write',
          condition: 'Writing the new display name fails after saving the replacement.',
          expectedResult: 'The verified replacement and previous display name are retained.',
        },
      },
    },
    stopped: {
      id: 'integration.completeChannelLogin.stopped',
      title: 'stops before reading the store for an update',
      condition: 'A prerequisite fails before the registration can be saved.',
      expectedResult:
        'Returns the classified AppError and its numeric code with empty params and no cause. Later stages and the store update are skipped.',
      patterns: {
        aborted: { label: 'already aborted', condition: 'The signal is already aborted.' },
        revoking: {
          label: 'revocation in progress',
          condition: 'The login snapshot is being revoked.',
        },
        exchange: {
          label: 'invalid code response',
          condition: 'The exchange returns no access token.',
        },
        scope: {
          label: 'insufficient scope',
          condition: 'The exchange issues tokens with only the email scope.',
          expectedResult:
            'Returns AUTH_SCOPE_NOT_GRANTED (3227) before requesting a channel or updating the store.',
        },
        channel: {
          label: 'unconfirmed channel',
          condition: 'The access token identifies no channels.',
        },
        refresh: {
          label: 'no refresh token',
          condition: 'Google issues no refresh token and the target has no registration.',
        },
      },
    },
    propagation: {
      id: 'integration.completeChannelLogin.propagation',
      title: 'forwards the original channel lookup failure',
      condition:
        'The code exchange succeeds but the channel lookup returns a YouTube quota error with HTTP status 403.',
      expectedResult:
        'Returns the same failure object with its HTTP status and skips the store update.',
    },
    save: {
      id: 'integration.completeChannelLogin.save',
      title: 'propagates failure from the locked save',
      condition: 'A confirmed channel has an issued refresh token but the save cannot proceed.',
      expectedResult:
        'Reads the record under the lock and returns the original save failure with empty params and no cause. The stored record is preserved.',
      patterns: {
        changed: {
          label: 'registration changed',
          condition: 'A registration was removed during the login.',
          expectedResult:
            'Returns AUTH_REGISTRATION_CHANGED (3210) and preserves the latest record.',
        },
        cancelled: {
          label: 'aborted at the lock',
          condition: 'The operation is aborted when it acquires the lock.',
          expectedResult: 'Returns AUTH_LOGIN_ABORTED (3208) and preserves the record.',
        },
      },
    },
  },
} as const satisfies CaseSuite
