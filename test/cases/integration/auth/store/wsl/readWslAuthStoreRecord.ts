import type { CaseSuite } from '#test/cases/types'

/** Connect the Python reader to a test Secret Service on Linux. */
export const wslSecretServiceSuite = {
  testFile: 'test/integration/auth/store/wsl/readWslAuthStoreRecord.test.ts',
  cases: {
    read: {
      id: 'integration.wslSecretService.read',
      title: 'reads only the matching item on the same service connection',
      condition: 'The initial lookup supplies paths and a fake service answers the Python reader.',
      expectedResult:
        'Checks the current match and returns the value, AUTH_STORE_LOCKED (3203) for a relocked item or AUTH_STORE_UNAVAILABLE (3204) for an ambiguous or replaced item.',
      patterns: {
        found: {
          label: 'unique item',
          condition: 'The fixed attributes select the original item.',
        },
        replaced: { label: 'replaced item', condition: 'Only a different item path matches.' },
        duplicate: { label: 'duplicate items', condition: 'Two paths match the fixed attributes.' },
        relocked: { label: 'locked during read', condition: 'The item locks just before reading.' },
      },
    },
  },
} as const satisfies CaseSuite
