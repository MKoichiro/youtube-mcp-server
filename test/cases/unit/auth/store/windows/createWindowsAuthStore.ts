import type { CaseSuite } from '#test/cases/types'

/** Verify that Windows reads and writes the same store and holds the lock until saving completes. */
export const createWindowsAuthStoreSuite = {
  testFile: 'test/unit/auth/store/windows/createWindowsAuthStore.test.ts',
  cases: {
    root: {
      id: 'unit.createWindowsAuthStore.root',
      title: 'binds reads, writes and the lock to the same root',
      condition: 'The environment changes after creating the store.',
      expectedResult:
        'Reads directly using the original root and passes the matching reader and writer to one locked operation, returning the original success result with its channel ID.',
      patterns: {
        explicit: { label: 'explicit root', condition: 'The caller supplies a custom root.' },
        environment: { label: 'default root', condition: 'The environment supplies the root.' },
      },
    },
    acquireFailure: {
      id: 'unit.createWindowsAuthStore.acquireFailure',
      title: 'skips the operation if the lock cannot be acquired',
      condition: 'Acquiring the write lock returns AUTH_STORE_UNAVAILABLE (3204).',
      expectedResult:
        'Returns the same failure result without reading, writing or releasing a lock.',
    },
    completion: {
      id: 'unit.createWindowsAuthStore.completion',
      title: 'holds the lock until the write settles and waits for release',
      condition: 'The write and the lock release complete independently.',
      expectedResult:
        'Starts release after saving and returns the original result only after release.',
    },
    operationFailure: {
      id: 'unit.createWindowsAuthStore.operationFailure',
      title: 'preserves a failure result from the operation',
      condition: 'The operation returns AUTH_REGISTRATION_CHANGED (3210).',
      expectedResult: 'Releases the lock and returns the original failure result.',
    },
    exception: {
      id: 'unit.createWindowsAuthStore.exception',
      title: 'preserves an exception from the operation',
      condition: 'The operation cannot return a result.',
      expectedResult: 'Releases the lock and rejects with the original exception.',
      patterns: {
        synchronous: { label: 'synchronous throw', condition: 'The operation throws directly.' },
        rejected: {
          label: 'rejected promise',
          condition: 'The operation returns a rejected promise.',
        },
      },
    },
  },
} as const satisfies CaseSuite
