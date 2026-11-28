import type { CaseSuite } from '#test/cases/types'

/** Verify how CLI authorization uses the store, terminal callbacks and completion messages. */
export const runAuthCommandSuite = {
  testFile: 'test/integration/cli/runAuthCommand.test.ts',
  cases: {
    login: {
      id: 'integration.runAuthCommand.login',
      title: 'passes login options and returns the saved channel after showing the consent URL',
      condition: 'Login receives the resolved store, cancellation signal and terminal callback.',
      expectedResult:
        'Writes the URL through the callback and returns only the channel description.',
      patterns: {
        named: {
          label: 'supplied path and channel name',
          condition: 'The path has surrounding spaces and the channel name contains a newline.',
          expectedResult: 'Passes the original path and quotes the saved name on one line.',
        },
        unnamed: {
          label: 'omitted path and unavailable name',
          condition: 'No client file is specified and the channel name is null.',
          expectedResult: 'Omits the path property and reports the ID and unavailable name.',
        },
      },
    },
    use: {
      id: 'integration.runAuthCommand.use',
      title: 'passes the terminal chooser into selection and reports the selected ID safely',
      condition:
        'Selection succeeds with a channel ID containing a bidirectional control character.',
      expectedResult:
        'Passes the store, chooser and signal. The ID in the completion message is escaped.',
    },
    logout: {
      id: 'integration.runAuthCommand.logout',
      title: 'returns completion after logout succeeds',
      condition: 'Logout succeeds using the resolved store and command signal.',
      expectedResult: 'Runs logout once and returns its completion message.',
    },
    storeFailure: {
      id: 'integration.runAuthCommand.storeFailure',
      title: 'returns the original store failure before starting an operation',
      condition: 'The environment cannot provide a credential store.',
      expectedResult:
        'Returns the same failure without starting any operation or writing to the terminal.',
      patterns: {
        login: { label: 'login', condition: 'The terminal requests login.' },
        use: { label: 'use', condition: 'The terminal requests channel selection.' },
        logout: { label: 'logout', condition: 'The terminal requests logout.' },
      },
    },
    operationFailure: {
      id: 'integration.runAuthCommand.operationFailure',
      title: 'propagates the failure returned by the requested operation',
      condition: 'The store is available and the requested operation fails.',
      expectedResult: 'Returns the same failure object, preserving its error code and parameters.',
      patterns: {
        login: {
          label: 'channel identification failed',
          condition: 'Login cannot identify the authorized channel.',
        },
        use: { label: 'selection interrupted', condition: 'The selection was interrupted.' },
        logout: {
          label: 'revocation timed out',
          condition: 'Logout reports an unconfirmed revocation because of a timeout.',
        },
      },
    },
  },
} as const satisfies CaseSuite
