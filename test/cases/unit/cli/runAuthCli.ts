import type { CaseSuite } from '#test/cases/types'

/** Check public authorization CLI messages and results after cancellation, persistence and log shutdown. */
export const runAuthCliSuite = {
  testFile: 'test/unit/cli/runAuthCli.test.ts',
  cases: {
    consent: {
      id: 'unit.runAuthCli.consent',
      title: 'reports completed consent and the unconfirmed channel separately',
      condition: 'Login returns 3205 after the user grants consent.',
      expectedResult: 'Prints the consent status, recovery message and code, and returns 1.',
    },
    unexpected: {
      id: 'unit.runAuthCli.unexpected',
      title: 'uses the public unexpected error for a rejected command',
      condition: 'The command throws an exception containing private text.',
      expectedResult: 'Writes only the public message with code 9001 and returns 1.',
    },
    outputFailure: {
      id: 'unit.runAuthCli.outputFailure',
      title: 'finishes logging after the terminal writer throws',
      condition: 'The command succeeds but its result cannot be written.',
      expectedResult: 'Returns 1 without retrying the write and shuts down logging.',
    },
    interrupted: {
      id: 'unit.runAuthCli.interrupted',
      title: 'waits for the operation result after two different signals',
      condition: 'Both signal callbacks run while the command is in progress.',
      expectedResult: 'Aborts the operation once and releases both process listeners.',
      patterns: {
        login: {
          label: 'interrupted login',
          condition: 'SIGINT arrives first and login returns 3208.',
          expectedResult: 'Reports 3208 and returns 130.',
        },
        use: {
          label: 'interrupted selection',
          condition: 'SIGTERM arrives first and selection returns 3230.',
          expectedResult: 'Reports 3230 and returns 143.',
        },
        logout: {
          label: 'interrupted logout',
          condition: 'SIGINT arrives first and logout returns 3232.',
          expectedResult: 'Reports 3232 and returns 130.',
        },
        saved: {
          label: 'completed save',
          condition: 'Logout finishes saving after SIGINT.',
          expectedResult: 'Reports successful logout and returns 0.',
        },
        failed: {
          label: 'failed save',
          condition: 'Logout cannot save its final progress after SIGTERM.',
          expectedResult: 'Reports the storage error 3204 and returns 1.',
        },
      },
    },
    loggingDeadline: {
      id: 'unit.runAuthCli.loggingDeadline',
      title: 'applies the shutdown deadline only while draining diagnostic logs',
      condition: 'The command takes over a second and the log destination then stalls.',
      expectedResult:
        'Waits for the command, interrupts log draining after one second and releases both listeners.',
    },
  },
} as const satisfies CaseSuite
