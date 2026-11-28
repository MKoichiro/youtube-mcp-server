import type { CaseSuite } from '#test/cases/types'

/** Cover reading the desktop application configuration file on the first connection. */
export const readDesktopClientFileSuite = {
  testFile: 'test/unit/auth/clientConfig/readDesktopClientFile.test.ts',
  cases: {
    valid: {
      id: 'unit.readDesktopClientFile.valid',
      title: 'reads a desktop client configuration',
      condition: 'The file contains valid credentials and an extra field.',
      expectedResult: 'Returns only the client ID and secret in the stored format.',
      patterns: {
        plain: { label: 'plain UTF-8', condition: 'The first byte starts the JSON object.' },
        bom: { label: 'UTF-8 BOM', condition: 'A UTF-8 byte order mark precedes the object.' },
      },
    },
    invalidJson: {
      id: 'unit.readDesktopClientFile.invalidJson',
      title: 'rejects invalid UTF-8 or JSON',
      condition: 'The file is readable.',
      expectedResult:
        'Returns AUTH_CLIENT_FILE_INVALID (3215) with only the invalid-client-json reason and no cause.',
      patterns: {
        empty: { label: 'empty file', condition: 'The file contains zero bytes.' },
        syntax: { label: 'broken JSON', condition: 'The object ends before its closing brace.' },
        encoding: {
          label: 'invalid byte inside a secret',
          condition: 'An otherwise valid credential contains an invalid UTF-8 byte.',
        },
      },
    },
    invalidConfig: {
      id: 'unit.readDesktopClientFile.invalidConfig',
      title: 'rejects an invalid desktop configuration',
      condition: 'The file contains well-formed UTF-8 JSON.',
      expectedResult:
        'Returns AUTH_CLIENT_FILE_INVALID (3215) with only the invalid-client-config reason and no cause.',
      patterns: {
        web: { label: 'web client', condition: 'The credentials are under web.' },
        missingSecret: { label: 'missing secret', condition: 'The desktop client has only an ID.' },
      },
    },
    missingFile: {
      id: 'unit.readDesktopClientFile.missingFile',
      title: 'reports an unreadable file',
      condition: 'The specified path does not exist.',
      expectedResult: 'Returns AUTH_CLIENT_FILE_UNREADABLE (3214) with empty params and no cause.',
    },
  },
} as const satisfies CaseSuite
