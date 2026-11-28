import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const httpShutdownSuite = {
  testFile: 'test/e2e/httpShutdown.test.ts',
  cases: {
    signals: {
      id: 'e2e.httpShutdown.signals',
      title: 'stops HTTP after a supported process signal',
      condition: 'The common entrypoint has started its HTTP listener before receiving a signal.',
      expectedResult:
        'The process exits with the expected code, one stopping reason, complete JSON diagnostics, and empty stdout.',
      patterns: {
        sigint: { label: 'SIGINT', condition: 'SIGINT is sent; the expected code is 130.' },
        sigterm: { label: 'SIGTERM', condition: 'SIGTERM is sent; the expected code is 143.' },
        existingCode: {
          label: 'existing exit code',
          condition: 'SIGTERM is sent while exitCode is already 23.',
        },
      },
    },
    realSdkCancellation: {
      id: 'e2e.httpShutdown.realSdkCancellation',
      title: 'aborts a real YouTube HTTP request during HTTP server shutdown',
      condition:
        'The real SDK reaches a local HTTP server that withholds its response, then SIGTERM is sent.',
      expectedResult:
        'The SDK connection closes before fixture cleanup, API and tool cancellation are logged after stopping, and the process exits with code 143.',
    },
    waitsForAllTools: {
      id: 'e2e.httpShutdown.waitsForAllTools',
      title: 'waits for every cancelled tool and retains the first shutdown reason',
      condition:
        'Two SDK promises remain pending after SIGTERM; SIGINT is acknowledged and the parent releases each cancelled request separately through IPC.',
      expectedResult:
        'The process stays alive until both requests finish, both cancellation records survive, and only the original SIGTERM reason and code 143 are recorded.',
    },
    forcedDeadline: {
      id: 'e2e.httpShutdown.forcedDeadline',
      title: 'forces exit when a running tool ignores cancellation',
      condition:
        'A pending SDK promise ignores its abort signal and an active interval keeps the HTTP process alive after SIGTERM.',
      expectedResult:
        'The process exits with code 143 within 900 to 3000 milliseconds without fabricated API or tool completion records.',
    },
  },
} as const satisfies CaseSuite
