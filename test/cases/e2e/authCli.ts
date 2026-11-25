import type { CaseSuite } from '#test/cases/types'

export const authCliSuite = {
  testFile: 'test/e2e/authCli.test.ts',
  cases: {
    command: {
      id: 'e2e.authCli.command',
      title: 'runs the auth command through the built entry point',
      condition: 'The CLI starts with an empty credential store and no YouTube API key.',
      expectedResult: 'Only the expected terminal message appears on stderr, with no store writes.',
      patterns: {
        usage: {
          label: 'invalid auth arguments',
          condition: 'An unexpected argument contains a private value.',
          expectedResult: 'It exits with code 1 and prints fixed auth usage that omits the value.',
        },
        login: {
          label: 'first login without a client file',
          condition: 'No desktop client file is supplied.',
          expectedResult: 'It exits with code 1 and displays error 3212 and the required option.',
        },
        logout: {
          label: 'logout with no registrations',
          condition: 'There is no Google connection to remove.',
          expectedResult: 'It confirms logout and exits with code 0.',
        },
      },
    },
    selection: {
      id: 'e2e.authCli.selection',
      title: 'selects a registered channel through standard input',
      condition: 'Two channels share a display name and the first is active.',
      expectedResult: 'The menu appears on stderr and stdout stays empty.',
      patterns: {
        second: {
          label: 'second channel',
          condition: 'The user enters the number of the second channel.',
          expectedResult: 'It saves its ID, confirms the selection, and exits with code 0.',
        },
        eof: {
          label: 'EOF',
          condition: 'Standard input closes before a choice.',
          expectedResult: 'It reports 3230, exits with code 1, and makes no write.',
        },
      },
    },
    interrupted: {
      id: 'e2e.authCli.interrupted',
      title: 'interrupts the channel prompt with a process signal',
      condition: 'On POSIX the parent sends a signal when the built CLI displays the menu.',
      expectedResult: 'It reports 3230 on stderr without writing to the store or stdout.',
      patterns: {
        sigint: { label: 'SIGINT', condition: 'SIGINT interrupts the prompt and yields code 130.' },
        sigterm: {
          label: 'SIGTERM',
          condition: 'SIGTERM interrupts the prompt and yields code 143.',
        },
      },
    },
  },
} as const satisfies CaseSuite
