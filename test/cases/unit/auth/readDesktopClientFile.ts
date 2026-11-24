import type { CaseSuite } from '#test/cases/types'

/** 初回連携で指定したデスクトップアプリ用設定ファイルの読み取り条件． */
export const readDesktopClientFileSuite = {
  testFile: 'test/unit/auth/readDesktopClientFile.test.ts',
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
      expectedResult: 'Returns only the invalid-client-json reason.',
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
      expectedResult: 'Returns only the invalid-client-config reason.',
      patterns: {
        web: { label: 'web client', condition: 'The credentials are under web.' },
        missingSecret: { label: 'missing secret', condition: 'The desktop client has only an ID.' },
      },
    },
    missingFile: {
      id: 'unit.readDesktopClientFile.missingFile',
      title: 'reports an unreadable file',
      condition: 'The specified path does not exist.',
      expectedResult: 'Returns only the client-file-unreadable reason.',
    },
  },
} as const satisfies CaseSuite
