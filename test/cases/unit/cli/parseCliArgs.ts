import type { CaseSuite } from '#test/cases/types'

/** Validate CLI arguments for server transport and terminal authorization commands. */
export const parseCliArgsSuite = {
  testFile: 'test/unit/cli/parseCliArgs.test.ts',
  cases: {
    server: {
      id: 'unit.parseCliArgs.server',
      title: 'selects the existing server transport',
      condition: 'Server startup arguments are supplied.',
      expectedResult: 'Returns the server command with the selected transport.',
      patterns: {
        default: { label: 'default', condition: 'There are no arguments.' },
        explicit: {
          label: 'separate value',
          condition: 'The transport option is followed by stdio.',
        },
        equals: { label: 'inline value', condition: 'HTTP is specified with an equals sign.' },
        repeated: {
          label: 'repeated option',
          condition: 'An unsupported transport is followed by a valid final value.',
        },
        end: { label: 'end of options', condition: 'Only the option terminator is present.' },
      },
    },
    auth: {
      id: 'unit.parseCliArgs.auth',
      title: 'selects the requested terminal operation',
      condition: 'A supported auth command is supplied.',
      expectedResult:
        'Returns the operation and includes the original file path only when supplied.',
      patterns: {
        login: { label: 'login', condition: 'Login has no file option.' },
        use: { label: 'use', condition: 'Use has no arguments.' },
        logout: { label: 'logout', condition: 'Logout has no arguments.' },
        path: {
          label: 'separate path',
          condition: 'A login file path has leading, internal and trailing spaces.',
        },
        inlinePath: {
          label: 'inline path',
          condition: 'An inline login file path starts with a hyphen.',
        },
        end: {
          label: 'end of options',
          condition: 'The use command ends with the option terminator.',
        },
      },
    },
    invalid: {
      id: 'unit.parseCliArgs.invalid',
      title: 'rejects invalid arguments without exposing their contents',
      condition: 'The supplied arguments violate the selected command syntax.',
      expectedResult: 'Returns null without throwing a parser exception.',
      patterns: {
        unknownOption: {
          label: 'unknown option',
          condition: 'Server startup has an unknown option.',
        },
        missingTransport: {
          label: 'missing transport value',
          condition: 'The transport option has no value.',
        },
        invalidTransport: {
          label: 'unsupported transport',
          condition: 'The transport value is outside the two supported modes.',
        },
        positional: {
          label: 'server positional argument',
          condition: 'The option terminator is followed by a positional argument.',
        },
        missingAction: {
          label: 'missing auth action',
          condition: 'The auth command has no action.',
        },
        unknownAction: {
          label: 'unknown auth action',
          condition: 'The auth action is unsupported.',
        },
        misplacedAuth: {
          label: 'misplaced auth command',
          condition: 'The auth command follows a server option.',
        },
        mixedOption: {
          label: 'server option during login',
          condition: 'The login command specifies a transport.',
        },
        extraArgument: {
          label: 'extra auth argument',
          condition: 'A login file path is supplied as a positional argument.',
        },
        missingFile: {
          label: 'missing file value',
          condition: 'The client file option has no value.',
        },
        emptyFile: {
          label: 'empty file path',
          condition: 'The client file option contains an empty string.',
        },
        repeatedFile: {
          label: 'duplicate file option',
          condition: 'Two client file options use separate and inline values.',
        },
        fileForUse: { label: 'file on use', condition: 'Use supplies a client file option.' },
        fileForLogout: {
          label: 'file on logout',
          condition: 'Logout supplies a client file option.',
        },
      },
    },
  },
} as const satisfies CaseSuite
