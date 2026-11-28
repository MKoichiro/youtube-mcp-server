import type { CaseSuite } from '#test/cases/types'

/** Read the encrypted Windows file and pass the record to the shared connection state parser. */
export const createWindowsAuthStoreReaderSuite = {
  testFile: 'test/unit/auth/store/windows/createWindowsAuthStoreReader.test.ts',
  cases: {
    paths: {
      id: 'unit.createWindowsAuthStoreReader.paths',
      title: 'resolves the file path for a fully qualified root',
      condition: 'The reader is given a local application data path.',
      expectedResult: 'Returns the fixed record path for an absolute root and undefined otherwise.',
      patterns: {
        absoluteDrive: {
          label: 'absolute drive path',
          condition: 'The root includes a drive and a space.',
        },
        networkShare: {
          label: 'network share',
          condition: 'The network path identifies a server and share.',
        },
        empty: { label: 'empty path', condition: 'The root is empty.' },
        relative: { label: 'relative path', condition: 'The root is relative.' },
        driveRelative: {
          label: 'drive relative',
          condition: 'The root depends on the current directory of a drive.',
        },
        rootRelative: {
          label: 'root relative',
          condition: 'The root depends on the current drive.',
        },
      },
    },
    unsupported: {
      id: 'unit.createWindowsAuthStoreReader.unsupported',
      title: 'rejects an unusable environment before file access',
      condition: 'The environment cannot provide a Windows record path.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without reading or decrypting a file.',
      patterns: {
        nonWindows: { label: 'non-Windows platform', condition: 'The platform is Linux.' },
        missingPath: {
          label: 'empty local application data path',
          condition: 'The environment has an empty LOCALAPPDATA value.',
        },
      },
    },
    missingRecord: {
      id: 'unit.createWindowsAuthStoreReader.missingRecord',
      title: 'checks the local application data root after a missing record',
      condition: 'Reading the record reports ENOENT.',
      expectedResult:
        'Only a confirmed directory yields successful null. Other outcomes return AUTH_STORE_UNAVAILABLE (3204).',
      patterns: {
        directory: {
          label: 'accessible directory',
          condition: 'The root exists and is a directory.',
        },
        regularFile: { label: 'regular file', condition: 'The root exists as a file.' },
        missingRoot: { label: 'absent root', condition: 'Looking up the root reports ENOENT.' },
        inaccessibleRoot: {
          label: 'inaccessible root',
          condition: 'Looking up the root fails for lack of permission.',
        },
      },
    },
    unreadable: {
      id: 'unit.createWindowsAuthStoreReader.unreadable',
      title: 'rejects a record that cannot supply ciphertext',
      condition: 'The record cannot be read as a nonempty sequence of bytes.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without inspecting the root or invoking decryption.',
      patterns: {
        denied: {
          label: 'access denied',
          condition: 'Reading the record fails for lack of permission.',
        },
        empty: { label: 'empty record', condition: 'The record contains zero bytes.' },
      },
    },
    freshState: {
      id: 'unit.createWindowsAuthStoreReader.freshState',
      title: 'decrypts the latest bytes for each state read',
      condition: 'Two reads through the same reader return different binary records.',
      expectedResult:
        'The common reader restores each state from the corresponding bytes in order.',
    },
    decryptionFailure: {
      id: 'unit.createWindowsAuthStoreReader.decryptionFailure',
      title: 'returns the decryption failure',
      condition:
        'The file contains bytes that the decryption function rejects with an AUTH_STORE_UNAVAILABLE (3204) result.',
      expectedResult:
        'Returns the original AUTH_STORE_UNAVAILABLE (3204) result without checking the root.',
    },
    unexpectedRejection: {
      id: 'unit.createWindowsAuthStoreReader.unexpectedRejection',
      title: 'preserves an unexpected exception from decryption',
      condition: 'Reading succeeds and the decryption function rejects with an ENOENT exception.',
      expectedResult: 'The reader rejects with the same exception without checking the root.',
    },
  },
} as const satisfies CaseSuite
