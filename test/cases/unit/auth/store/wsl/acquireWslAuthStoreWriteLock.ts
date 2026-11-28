import type { CaseSuite } from '#test/cases/types'

/** Verify WSL2 update lock acquisition and file handle ownership. */
export const acquireWslAuthStoreWriteLockSuite = {
  testFile: 'test/unit/auth/store/wsl/acquireWslAuthStoreWriteLock.test.ts',
  cases: {
    owner: {
      id: 'unit.acquireWslAuthStoreWriteLock.owner',
      title: 'returns the open directory handle after acquiring the lock',
      condition: 'The account owns the private directory and the lock helper exits successfully.',
      expectedResult:
        'Uses the account home, opens the directory without following a final symlink, and passes its descriptor to flock with a thirty second deadline. The caller owns the handle.',
    },
    environment: {
      id: 'unit.acquireWslAuthStoreWriteLock.environment',
      title: 'rejects a process without a usable Linux account home',
      condition: 'The process cannot use the required account directory.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) before touching storage or starting a helper.',
      patterns: {
        platform: { label: 'unsupported platform', condition: 'The process runs on Windows.' },
        account: { label: 'account lookup failed', condition: 'Looking up the account throws.' },
        relative: { label: 'relative home', condition: 'The account home is relative.' },
      },
    },
    directory: {
      id: 'unit.acquireWslAuthStoreWriteLock.directory',
      title: 'handles directory preparation errors before a descriptor is acquired',
      condition: 'The lock directory cannot be opened.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without starting the helper or closing an unowned descriptor.',
      patterns: {
        mkdir: { label: 'directory creation failed', condition: 'Creating the directory fails.' },
        open: { label: 'open rejected', condition: 'Opening the directory fails.' },
      },
    },
    identity: {
      id: 'unit.acquireWslAuthStoreWriteLock.identity',
      title: 'validates the directory through its open handle',
      condition: 'The handle cannot establish that the directory is private to this account.',
      expectedResult:
        'Closes the handle once and returns AUTH_STORE_UNAVAILABLE (3204) before starting the helper.',
      patterns: {
        stat: { label: 'stat failed', condition: 'Reading the open directory metadata fails.' },
        owner: { label: 'different owner', condition: 'The directory belongs to another account.' },
        group: { label: 'group access', condition: 'The group can access the directory.' },
        other: { label: 'other access', condition: 'Other users can access the directory.' },
      },
    },
    helper: {
      id: 'unit.acquireWslAuthStoreWriteLock.helper',
      title: 'releases the handle if exclusive locking fails',
      condition: 'The helper cannot confirm ownership of the lock.',
      expectedResult:
        'Closes the directory handle exactly once and returns AUTH_STORE_UNAVAILABLE (3204).',
      patterns: {
        contention: {
          label: 'wait expired',
          condition: 'The helper exits with the conflict status.',
        },
        signal: { label: 'signal', condition: 'A signal terminates the helper.' },
        launch: { label: 'launch error', condition: 'The child emits an error event.' },
        exception: { label: 'spawn exception', condition: 'Starting the helper throws.' },
      },
    },
  },
} as const satisfies CaseSuite
