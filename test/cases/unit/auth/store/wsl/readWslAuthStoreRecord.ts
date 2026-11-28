import type { CaseSuite } from '#test/cases/types'

/** Verify child process arguments and exit results when reading WSL2 records. */
export const readWslAuthStoreRecordSuite = {
  testFile: 'test/unit/auth/store/wsl/readWslAuthStoreRecord.test.ts',
  cases: {
    read: {
      id: 'unit.readWslAuthStoreRecord.read',
      title: 'starts the isolated system Python reader and joins output bytes before decoding',
      condition:
        'The child writes UTF-8 split inside a multibyte character and exits successfully.',
      expectedResult:
        'Passes both paths and fixed attributes, pipes only stdout, sets the timeout and preserves the full text.',
    },
    empty: {
      id: 'unit.readWslAuthStoreRecord.empty',
      title: 'preserves an empty secret from a successful process',
      condition: 'The search finds an item and the reader exits successfully with no output.',
      expectedResult: 'Returns an empty string.',
    },
    absent: {
      id: 'unit.readWslAuthStoreRecord.absent',
      title: 'skips the secret reader when there is no item',
      condition: 'The search confirms the record is absent.',
      expectedResult: 'Returns a successful null result without starting Python.',
    },
    exitFailure: {
      id: 'unit.readWslAuthStoreRecord.exitFailure',
      title: 'uses the termination status and discards output from an unsuccessful process',
      condition: 'The child writes some bytes before it terminates.',
      expectedResult:
        'Returns AUTH_STORE_LOCKED (3203) for the lock status and AUTH_STORE_UNAVAILABLE (3204) otherwise, with empty params and no cause.',
      patterns: {
        locked: { label: 'locked', condition: 'The child exits with the lock status code.' },
        failed: { label: 'failure', condition: 'The child exits with a general error.' },
        timeout: { label: 'timeout signal', condition: 'The timeout sends SIGTERM.' },
      },
    },
    launchFailure: {
      id: 'unit.readWslAuthStoreRecord.launchFailure',
      title: 'classifies a child launch error as unavailable',
      condition: 'The child emits an error event before closing.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without surfacing the error message.',
    },
    outputFailure: {
      id: 'unit.readWslAuthStoreRecord.outputFailure',
      title: 'discards partial bytes when the output stream fails',
      condition:
        'The output stream fails after writing some bytes but the child exits successfully.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204).',
    },
    spawnException: {
      id: 'unit.readWslAuthStoreRecord.spawnException',
      title: 'classifies a synchronous spawn exception as unavailable',
      condition: 'Starting the reader throws before a process exists.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without surfacing the exception.',
    },
  },
} as const satisfies CaseSuite
