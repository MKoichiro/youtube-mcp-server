import type { CaseSuite } from '#test/cases/types'

/** Cover WSL2 store item lookup and reading the UTF-8 record. */
export const createWslAuthStoreReaderSuite = {
  testFile: 'test/unit/auth/store/wsl/createWslAuthStoreReader.test.ts',
  cases: {
    absent: {
      id: 'unit.createWslAuthStoreReader.absent',
      title: 'returns null when the search confirms there is no item',
      condition: 'The search succeeds with a null item path.',
      expectedResult: 'Returns a successful null result without reading a secret.',
    },
    lookupFailure: {
      id: 'unit.createWslAuthStoreReader.lookupFailure',
      title: 'preserves the search failure',
      condition: 'The search fails before it can supply a location.',
      expectedResult: 'Returns the original AppError failure result without reading any item.',
      patterns: {
        locked: { label: 'locked', condition: 'The search reports a locked store.' },
        unavailable: { label: 'unavailable', condition: 'The search fails to access the store.' },
      },
    },
    fresh: {
      id: 'unit.createWslAuthStoreReader.fresh',
      title: 'resolves both paths and decodes the current bytes on every read',
      condition: 'Two reads find different collections and items with different UTF-8 secrets.',
      expectedResult:
        'Search starts at read time, each path pair reaches the secret reader and both strings are decoded.',
    },
    readFailure: {
      id: 'unit.createWslAuthStoreReader.readFailure',
      title: 'preserves the failure of an item found by the search',
      condition: 'The item was found before the secret reader reports a failure.',
      expectedResult: 'Returns the original AppError failure result from the secret reader.',
      patterns: {
        locked: { label: 'relocked item', condition: 'The store locks before the secret is read.' },
        unavailable: { label: 'lost item', condition: 'The item disappears after the search.' },
      },
    },
    rejected: {
      id: 'unit.createWslAuthStoreReader.rejected',
      title: 'maps an unexpected secret reader rejection to unavailable',
      condition: 'The secret reader rejects with a transport error.',
      expectedResult: 'Returns AUTH_STORE_UNAVAILABLE (3204) and omits the underlying diagnostic.',
    },
    invalidBytes: {
      id: 'unit.createWslAuthStoreReader.invalidBytes',
      title: 'rejects malformed UTF-8',
      condition: 'The secret contains a two-byte sequence with an invalid continuation byte.',
      expectedResult:
        'Returns AUTH_STORE_UNAVAILABLE (3204) without substituting a replacement character.',
    },
    invalidRecord: {
      id: 'unit.createWslAuthStoreReader.invalidRecord',
      title: 'passes decoded text through to state validation',
      condition: 'The item contains valid UTF-8 bytes but no valid state.',
      expectedResult:
        'Returns the decoded string. The state reader reports AUTH_STORE_RECORD_INVALID (3207) with an invalid-json or invalid-state reason and no cause.',
      patterns: {
        empty: { label: 'empty secret', condition: 'The secret has zero bytes.' },
        syntax: {
          label: 'incomplete JSON',
          condition: 'The string contains only an opening brace.',
        },
        schema: { label: 'invalid state', condition: 'The string contains an empty JSON object.' },
      },
    },
  },
} as const satisfies CaseSuite
