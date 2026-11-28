import type { CaseSuite } from '#test/cases/types'

/** Identify the Windows store and check pipe acquisition conditions and wait timeouts. */
export const acquireWindowsAuthStoreWriteLockSuite = {
  testFile: 'test/unit/auth/store/windows/acquireWindowsAuthStoreWriteLock.test.ts',
  cases: {
    owner: {
      id: 'unit.acquireWindowsAuthStoreWriteLock.owner',
      title: 'returns ownership of the exclusive pipe until disposal',
      condition: 'The store directory is accessible and its pipe is available.',
      expectedResult:
        'Uses the directory identity to bind the pipe, discards connections and leaves disposal to the owner.',
    },
    directoryIdentity: {
      id: 'unit.acquireWindowsAuthStoreWriteLock.directoryIdentity',
      title: 'identifies each lock by the physical store directory',
      condition:
        'Paths refer to the same directory, a different device, or a different directory on the same device.',
      expectedResult:
        'The path aliases share a pipe name and each distinct directory has its own name.',
    },
    contention: {
      id: 'unit.acquireWindowsAuthStoreWriteLock.contention',
      title: 'retries after a competing owner releases the pipe',
      condition: 'The first bind reports that the name is in use and the next bind succeeds.',
      expectedResult:
        'Waits for one retry interval, acquires the same pipe and returns a disposable owner.',
    },
    timeout: {
      id: 'unit.acquireWindowsAuthStoreWriteLock.timeout',
      title: 'stops waiting at the lock deadline',
      condition: 'A competing owner holds the pipe throughout all attempts.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) after thirty seconds without disposing another owner.',
    },
    unsupported: {
      id: 'unit.acquireWindowsAuthStoreWriteLock.unsupported',
      title: 'rejects an unusable environment',
      condition: 'The lock cannot be located for this process.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) before accessing the file system or opening a pipe.',
      patterns: {
        platform: { label: 'unsupported platform', condition: 'The platform is Linux.' },
        relative: {
          label: 'relative path',
          condition: 'The local application data path is relative.',
        },
      },
    },
    storage: {
      id: 'unit.acquireWindowsAuthStoreWriteLock.storage',
      title: 'rejects an inaccessible store directory',
      condition: 'Preparing or identifying the store directory fails.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) before attempting to acquire the pipe.',
      patterns: {
        root: { label: 'unreachable root', condition: 'Inspecting the root fails.' },
        regularFile: { label: 'regular file', condition: 'The root is a regular file.' },
        createDirectory: {
          label: 'directory creation',
          condition: 'Creating the store directory fails.',
        },
        identity: {
          label: 'directory identity',
          condition: 'Reading the store directory identity fails.',
        },
      },
    },
    bindFailure: {
      id: 'unit.acquireWindowsAuthStoreWriteLock.bindFailure',
      title: 'returns immediately on a pipe error other than contention',
      condition: 'Binding the named pipe fails with access denied.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) after one attempt without waiting.',
    },
  },
} as const satisfies CaseSuite
