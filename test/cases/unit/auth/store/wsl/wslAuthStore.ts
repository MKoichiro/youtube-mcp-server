import type { CaseSuite } from '#test/cases/types'

/** Check which WSL2 store is read and how long updates hold the lock. */
export const wslAuthStoreSuite = {
  testFile: 'test/unit/auth/store/wsl/wslAuthStore.test.ts',
  cases: {
    read: {
      id: 'unit.wslAuthStore.read',
      title: 'looks up the current item on each ordinary read',
      condition: 'The first read finds no item and the second finds an existing record.',
      expectedResult: 'Returns null then the current record and never acquires a write lock.',
    },
    update: {
      id: 'unit.wslAuthStore.update',
      title: 'binds both operations to the location found after locking and waits for the save',
      condition: 'Acquiring the lock and saving the changed record complete independently.',
      expectedResult:
        'Looks up once after acquiring, reads and writes the same location, and returns the original result with its channel ID after saving and closing the handle.',
    },
    acquireFailure: {
      id: 'unit.wslAuthStore.acquireFailure',
      title: 'skips lookup and update when locking fails',
      condition: 'The write lock cannot be acquired.',
      expectedResult:
        'Returns the original AUTH_STORE_UNAVAILABLE (3204) failure before looking up an item or calling the operation.',
    },
    lookupFailure: {
      id: 'unit.wslAuthStore.lookupFailure',
      title: 'releases the lock when the item lookup fails',
      condition: 'The lookup inside the lock fails.',
      expectedResult:
        'Returns the original failure and closes the handle without starting the operation.',
      patterns: {
        locked: { label: 'locked collection', condition: 'The collection is locked.' },
        unavailable: { label: 'lookup unavailable', condition: 'Access to the collection fails.' },
      },
    },
    operationFailure: {
      id: 'unit.wslAuthStore.operationFailure',
      title: 'preserves an update failure and releases the lock',
      condition: 'The operation returns an AUTH_REGISTRATION_CHANGED failure.',
      expectedResult: 'Returns the original failure after closing the handle.',
    },
    exception: {
      id: 'unit.wslAuthStore.exception',
      title: 'releases the lock when the update rejects',
      condition: 'The operation rejects after lookup.',
      expectedResult: 'Closes the handle and propagates the same exception.',
    },
  },
} as const satisfies CaseSuite
