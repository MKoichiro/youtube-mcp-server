import type { CaseSuite } from '#test/cases/types'

/** Exercise Linux flock across processes and check ownership of inherited file descriptors. */
export const wslAuthStoreLockSuite = {
  testFile: 'test/integration/auth/store/wsl/acquireWslAuthStoreWriteLock.test.ts',
  cases: {
    exclusive: {
      id: 'integration.wslAuthStoreLock.exclusive',
      title: 'excludes another process until the owner disposes the handle',
      condition:
        'A separate process attempts to lock the same directory before and after disposal.',
      expectedResult: 'The first attempt reports contention and the second acquires the lock.',
    },
    inherited: {
      id: 'integration.wslAuthStoreLock.inherited',
      title: 'retains the lock through an inherited descriptor',
      condition: 'A child inherits the handle and the parent closes its own copy.',
      expectedResult: 'Another process encounters contention until the child exits.',
    },
  },
} as const satisfies CaseSuite
