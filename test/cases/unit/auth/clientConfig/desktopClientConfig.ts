import type { CaseSuite } from '#test/cases/types'

/** Validate the desktop Google client configuration and its stored representation. */
export const desktopClientConfigSuite = {
  testFile: 'test/unit/auth/clientConfig/desktopClientConfig.test.ts',
  cases: {
    desktopInput: {
      id: 'unit.desktopClientConfig.desktopInput',
      title: 'extracts two credentials from an installed desktop client',
      condition: 'The installed object contains a valid client ID and secret.',
      expectedResult: 'Returns exactly clientId and clientSecret with their original values.',
      patterns: {
        requiredOnly: {
          label: 'required fields only',
          condition: 'Only the required fields are present.',
        },
        additionalFields: {
          label: 'additional fields',
          condition: 'Both the root and the installed object contain extra fields.',
        },
      },
    },
    storedInput: {
      id: 'unit.desktopClientConfig.storedInput',
      title: 'reads both stored credentials',
      condition: 'The stored configuration contains a valid clientId and clientSecret.',
      expectedResult: 'Returns both fields with their original values.',
    },
    invalidDesktopInput: {
      id: 'unit.desktopClientConfig.invalidDesktopInput',
      title: 'rejects an invalid desktop file structure',
      condition: 'The input does not contain a valid installed object.',
      expectedResult: 'Desktop file validation fails.',
      patterns: {
        missingInstalled: { label: 'missing installed', condition: 'The root is an empty object.' },
        webOnly: { label: 'web client only', condition: 'The credentials are under web.' },
        nullInstalled: { label: 'null installed', condition: 'The installed field is null.' },
        storedFormat: {
          label: 'stored format',
          condition: 'Both credentials use their stored field names at the root.',
        },
      },
    },
    desktopFormatInStore: {
      id: 'unit.desktopClientConfig.desktopFormatInStore',
      title: 'rejects desktop file structure when reading stored credentials',
      condition: 'The stored value has only an installed object with both credentials.',
      expectedResult: 'Stored configuration validation fails.',
    },
    missingField: {
      id: 'unit.desktopClientConfig.missingField',
      title: 'requires both credential fields',
      condition: 'The desktop and stored configurations contain only one credential.',
      expectedResult: 'Both schemas reject their respective inputs.',
      patterns: {
        id: { label: 'missing client ID', condition: 'The client secret is present on its own.' },
        secret: {
          label: 'missing client secret',
          condition: 'The client ID is present on its own.',
        },
      },
    },
    invalidCredential: {
      id: 'unit.desktopClientConfig.invalidCredential',
      title: 'rejects an invalid credential value in either field',
      condition: 'The same value is tested in each credential field, with the other field valid.',
      expectedResult: 'Both desktop and stored configuration validation fail for each field.',
      patterns: {
        undefined: { label: 'undefined', condition: 'The field is explicitly undefined.' },
        null: { label: 'null', condition: 'The field is null.' },
        number: { label: 'number', condition: 'The field contains a number.' },
        empty: { label: 'empty string', condition: 'The field contains an empty string.' },
        whitespaceOnly: {
          label: 'whitespace only',
          condition: 'The string contains only a space.',
        },
        leadingWhitespace: { label: 'leading tab', condition: 'The string starts with a tab.' },
        trailingWhitespace: {
          label: 'trailing newline',
          condition: 'The string ends with a newline.',
        },
      },
    },
  },
} as const satisfies CaseSuite
