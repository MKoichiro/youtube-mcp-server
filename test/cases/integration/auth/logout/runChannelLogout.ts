import type { CaseSuite } from '#test/cases/types'

/** Cover disabling access, requesting bulk revocation, saving under lock and resuming after interruption. */
export const runChannelLogoutSuite = {
  testFile: 'test/integration/auth/logout/runChannelLogout.test.ts',
  cases: {
    complete: {
      id: 'integration.runChannelLogout.complete',
      title:
        'disables all registrations before sending and saves each distinct token under its own lock',
      condition: 'Three channels have two distinct refresh tokens.',
      expectedResult:
        'Each request observes its pending record. The same lock covers the read, request and save. The last write keeps only the client settings.',
    },
    empty: {
      id: 'integration.runChannelLogout.empty',
      title: 'returns success when there are no registrations to revoke',
      condition: 'The store can be read.',
      expectedResult: 'Sends no request and leaves the stored record untouched.',
      patterns: {
        absent: { label: 'no record', condition: 'There is no saved record.' },
        settings: { label: 'only settings', condition: 'The ready record contains zero channels.' },
      },
    },
    resume: {
      id: 'integration.runChannelLogout.resume',
      title: 'retries only the unconfirmed token after a partial logout',
      condition:
        'The store is already revoking two tokens. Google confirms the first and the second request fails.',
      expectedResult:
        'Returns 3231 with only the second token pending. The next logout sends only that token and completes.',
    },
    saveFailure: {
      id: 'integration.runChannelLogout.saveFailure',
      title: 'recovers when Google confirmed a token but its progress could not be saved',
      condition:
        'A progress write fails after confirmation and Google returns invalid_token for that token on the next logout.',
      expectedResult:
        'Returns the original store failure and retains both tokens. The retry saves the already invalid token and finishes the other one.',
    },
    startFailure: {
      id: 'integration.runChannelLogout.startFailure',
      title: 'does not contact Google when saving the initial disabled state fails',
      condition: 'A ready registration exists and the first write returns a store error.',
      expectedResult:
        'Returns the original failure without sending a request or changing the ready record.',
    },
    readFailure: {
      id: 'integration.runChannelLogout.readFailure',
      title: 'stops before contacting Google when reading the latest pending record fails',
      condition:
        'The initial locked read succeeds but the following progress read reports a locked store.',
      expectedResult: 'Returns the original store failure and performs no request or write.',
    },
    waitAbort: {
      id: 'integration.runChannelLogout.waitAbort',
      title: 'observes cancellation while acquiring the next token lock',
      condition: 'The terminal aborts after the initial write, just as the next lock is granted.',
      expectedResult: 'Returns 3232 without sending a request and keeps the token pending.',
    },
    confirmedAbort: {
      id: 'integration.runChannelLogout.confirmedAbort',
      title: 'saves the confirmed token when a successful response coincides with cancellation',
      condition: 'The signal fires as the mocked transport supplies a successful response.',
      expectedResult: 'Saves the confirmed token before considering another request.',
      patterns: {
        remaining: {
          label: 'more work remains',
          condition: 'Another distinct token is pending.',
          expectedResult: 'Returns 3232 and leaves the second token pending.',
        },
        last: {
          label: 'last distinct token',
          condition: 'An existing record contains the final token twice.',
          expectedResult: 'Returns success, sends only one request and saves the ready record.',
        },
      },
    },
    concurrent: {
      id: 'integration.runChannelLogout.concurrent',
      title: 'serializes overlapping logouts without sending a token twice',
      condition: 'Two invocations share a ready store and request logout concurrently.',
      expectedResult:
        'Both succeed, each distinct token is sent once, and the ready record retains the client settings.',
    },
    newLogin: {
      id: 'integration.runChannelLogout.newLogin',
      title: 'leaves registrations created after a concurrent logout intact',
      condition:
        'Another terminal completes logout and registers a new channel between the older logout locks.',
      expectedResult:
        'The older logout finishes successfully without revoking or overwriting the new registration.',
    },
  },
} as const satisfies CaseSuite
