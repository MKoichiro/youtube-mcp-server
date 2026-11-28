import type { CaseSuite } from '#test/cases/types'

const readyStates = {
  configured: { label: 'no channels', condition: 'The ready state has an empty channel list.' },
  registered: { label: 'registered channel', condition: 'The ready state has an active channel.' },
} as const

/** Cover browser consent configuration and reading the client file only on the first connection. */
export const resolveLoginClientConfigSuite = {
  testFile: 'test/unit/auth/login/resolveLoginClientConfig.test.ts',
  cases: {
    missingFileOption: {
      id: 'unit.resolveLoginClientConfig.missingFileOption',
      title: 'requires a client file for the first login',
      condition: 'No stored state and no file path are available.',
      expectedResult:
        'Returns AUTH_CLIENT_FILE_REQUIRED (3212) with empty params and no cause without reading a file.',
    },
    fileResult: {
      id: 'unit.resolveLoginClientConfig.fileResult',
      title: 'uses the desktop client file for the first login',
      condition: 'A file path is supplied and there is no stored state.',
      expectedResult: 'Reads the specified path exactly once and returns the same result object.',
      patterns: {
        valid: { label: 'valid file', condition: 'The reader returns the client configuration.' },
        unreadable: { label: 'unreadable file', condition: 'The reader cannot access the file.' },
        invalidJson: { label: 'invalid JSON', condition: 'The reader reports invalid JSON.' },
        invalidConfig: {
          label: 'invalid configuration',
          condition: 'The JSON does not contain a valid desktop configuration.',
        },
      },
    },
    savedConfig: {
      id: 'unit.resolveLoginClientConfig.savedConfig',
      title: 'uses the saved client configuration',
      condition: 'There is a ready state and no file path is supplied.',
      expectedResult: 'Returns the stored configuration without calling the file reader.',
      patterns: readyStates,
    },
    unexpectedFile: {
      id: 'unit.resolveLoginClientConfig.unexpectedFile',
      title: 'rejects an explicit file for an existing configuration',
      condition: 'A file path is supplied for a ready state.',
      expectedResult:
        'Returns AUTH_CLIENT_FILE_UNEXPECTED (3213) with empty params and no cause without reading a file.',
      patterns: readyStates,
    },
    revoking: {
      id: 'unit.resolveLoginClientConfig.revoking',
      title: 'blocks login during revocation',
      condition: 'The stored state contains a pending revocation.',
      expectedResult:
        'Returns AUTH_REVOCATION_IN_PROGRESS (3209) with empty params and no cause without reading a file.',
      patterns: {
        omitted: { label: 'no file path', condition: 'The file option is omitted.' },
        supplied: { label: 'file path present', condition: 'The file option is supplied.' },
      },
    },
  },
} as const satisfies CaseSuite
