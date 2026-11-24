import type { CaseSuite } from '#test/cases/types'

/** コード交換からチャンネル登録までを通し，結果と保管庫の更新を確認する条件． */
export const completeChannelLoginSuite = {
  testFile: 'test/integration/auth/completeChannelLogin.test.ts',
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
        'Returns the cause without issuing requests for later stages or entering the save operation.',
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
    save: {
      id: 'integration.completeChannelLogin.save',
      title: 'propagates failure from the locked save',
      condition: 'A confirmed channel has an issued refresh token but the save cannot proceed.',
      expectedResult:
        'Reads the record under the lock and returns the save failure without writing.',
      patterns: {
        changed: {
          label: 'registration changed',
          condition: 'A registration was removed during the login.',
          expectedResult: 'Returns registration-changed and preserves the latest record.',
        },
        cancelled: {
          label: 'aborted at the lock',
          condition: 'The operation is aborted when it acquires the lock.',
          expectedResult: 'Returns login-aborted and preserves the record.',
        },
      },
    },
  },
} as const satisfies CaseSuite
