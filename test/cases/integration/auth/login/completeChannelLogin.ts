import type { CaseSuite } from '#test/cases/types'

/** Trace code exchange through channel registration and check the result and store updates. */
export const completeChannelLoginSuite = {
  testFile: 'test/integration/auth/login/completeChannelLogin.test.ts',
  cases: {
    issued: {
      id: 'integration.completeChannelLogin.issued',
      title: 'stores the channel identified by the code exchange',
      condition:
        'The callback returns a code for the prepared consent request and Google issues a refresh token.',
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
    reauthorize: {
      id: 'integration.completeChannelLogin.reauthorize',
      title: 'uses the confirmed channel ID to verify its saved token',
      condition:
        'The code response omits the refresh token, the first channel lookup omits its name, and a different registered channel is active.',
      expectedResult:
        'Refreshes the identified channel token, verifies the new access token and returns a null name. The stored name, token and selection remain intact.',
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
