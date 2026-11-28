import type { CaseSuite } from '#test/cases/types'

/** Verify child process input and exit results when saving WSL2 records. */
export const createWslAuthStoreWriterSuite = {
  testFile: 'test/unit/auth/store/wsl/createWslAuthStoreWriter.test.ts',
  cases: {
    write: {
      id: 'unit.createWslAuthStoreWriter.write',
      title: 'sends the full UTF-8 record through standard input to the expected target',
      condition: 'The child accepts a record containing multibyte characters and exits with zero.',
      expectedResult:
        'Starts the writer on demand, passes the target, fixed attributes and byte length in the arguments, inherits the lock as descriptor 3 and returns success.',
      patterns: {
        create: { label: 'new item', condition: 'The item path from the previous lookup is null.' },
        update: { label: 'existing item', condition: 'The lookup returned a concrete item path.' },
      },
    },
    exitFailure: {
      id: 'unit.createWslAuthStoreWriter.exitFailure',
      title: 'maps unsuccessful child termination to an access error',
      condition: 'Input completes but the child does not finish successfully.',
      expectedResult:
        'Returns AUTH_STORE_LOCKED (3203) for the lock status and AUTH_STORE_UNAVAILABLE (3204) for other failures, with empty params and no cause.',
      patterns: {
        locked: { label: 'locked', condition: 'The child exits with the lock status code.' },
        failed: { label: 'general failure', condition: 'The child exits with an error.' },
        signaled: { label: 'signal', condition: 'The timeout terminates the child with SIGTERM.' },
      },
    },
    interruptedInput: {
      id: 'unit.createWslAuthStoreWriter.interruptedInput',
      title: 'requires a complete input transfer even after a zero exit',
      condition: 'Standard input fails while sending the record, and the child exits with zero.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without the record or stream diagnostic in the error message.',
    },
    closedLock: {
      id: 'unit.createWslAuthStoreWriter.closedLock',
      title: 'rejects a writer after its lock handle has been closed',
      condition: 'The handle is closed between creating the writer and calling it.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without starting a child.',
    },
    missingInput: {
      id: 'unit.createWslAuthStoreWriter.missingInput',
      title: 'rejects a successful exit when the input pipe is missing',
      condition: 'The child has no standard input stream and exits with zero.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) because the record could not be sent.',
    },
    launchError: {
      id: 'unit.createWslAuthStoreWriter.launchError',
      title: 'handles a failed child launch',
      condition: 'The child emits an error event before closing.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204).',
    },
    spawnException: {
      id: 'unit.createWslAuthStoreWriter.spawnException',
      title: 'handles a synchronous spawn exception',
      condition: 'Starting the child throws immediately.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204).',
    },
    unsupported: {
      id: 'unit.createWslAuthStoreWriter.unsupported',
      title: 'rejects an unsupported writer target before spawning',
      condition: 'The writer cannot address the target as a valid WSL item.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) without starting a child.',
      patterns: {
        otherOs: { label: 'other OS', condition: 'The current platform is Windows.' },
        rootPath: {
          label: 'root path',
          condition: 'The previous lookup supplied a literal slash as the item path.',
        },
      },
    },
  },
} as const satisfies CaseSuite
