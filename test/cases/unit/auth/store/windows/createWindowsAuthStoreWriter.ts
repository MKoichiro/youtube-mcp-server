import type { CaseSuite } from '#test/cases/types'

/** Check creation and replacement of encrypted Windows files and cleanup after failures. */
export const createWindowsAuthStoreWriterSuite = {
  testFile: 'test/unit/auth/store/windows/createWindowsAuthStoreWriter.test.ts',
  cases: {
    save: {
      id: 'unit.createWindowsAuthStoreWriter.save',
      title: 'writes ciphertext and replaces the record after closing the temporary file',
      condition: 'Two saves succeed through the same writer using the local application data root.',
      expectedResult:
        'Each save opens a distinct sibling exclusively, writes the corresponding bytes, syncs, closes and replaces the same record.',
    },
    unsupported: {
      id: 'unit.createWindowsAuthStoreWriter.unsupported',
      title: 'rejects an unusable environment',
      condition: 'The writer cannot use the local application data path.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) before encryption or file access.',
      patterns: {
        platform: { label: 'non-Windows platform', condition: 'The platform is Linux.' },
        path: { label: 'relative root', condition: 'The configured root is relative.' },
      },
    },
    protection: {
      id: 'unit.createWindowsAuthStoreWriter.protection',
      title: 'rejects unusable encryption output',
      condition: 'The encryption function cannot provide ciphertext to save.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) before accessing the file system.',
      patterns: {
        unavailable: {
          label: 'protection failure',
          condition: 'Encryption returns AUTH_STORE_UNAVAILABLE (3204).',
          expectedResult:
            'Returns the original AUTH_STORE_UNAVAILABLE (3204) result before accessing the file system.',
        },
        empty: {
          label: 'empty ciphertext',
          condition: 'Encryption succeeds with zero bytes.',
          expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) before accessing the file system.',
        },
      },
    },
    beforeOwnership: {
      id: 'unit.createWindowsAuthStoreWriter.beforeOwnership',
      title: 'preserves existing files before acquiring a temporary file',
      condition: 'No new temporary file has been opened.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without writing, renaming or deleting any file.',
      patterns: {
        stat: { label: 'root inspection', condition: 'Looking up the root fails.' },
        regularFile: { label: 'regular file', condition: 'The root is a regular file.' },
        mkdir: {
          label: 'directory creation',
          condition: 'Creating the application directory fails.',
        },
        collision: {
          label: 'name collision',
          condition: 'A temporary file with the same name already exists.',
        },
      },
    },
    afterOwnership: {
      id: 'unit.createWindowsAuthStoreWriter.afterOwnership',
      title: 'handles failure after creating a temporary file',
      condition: 'The writer has exclusively opened its temporary file.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204), closes the handle, and attempts to delete only its own temporary file. Replacement is attempted only after a successful close.',
      patterns: {
        write: { label: 'write failure', condition: 'Writing the ciphertext fails.' },
        sync: { label: 'sync failure', condition: 'Syncing the file fails.' },
        close: { label: 'close failure', condition: 'Closing the file fails.' },
        rename: { label: 'rename failure', condition: 'Replacing the saved record fails.' },
        cleanup: {
          label: 'cleanup failure',
          condition: 'Both renaming and deleting the temporary file fail.',
        },
      },
    },
  },
} as const satisfies CaseSuite
