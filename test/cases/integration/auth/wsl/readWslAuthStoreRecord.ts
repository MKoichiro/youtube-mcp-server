import type { CaseSuite } from '#test/cases/types'

/** Linux で実際の Python 読み出し処理とテスト用 Secret Service をつなぐケース． */
export const wslSecretServiceSuite = {
  testFile: 'test/integration/auth/wsl/readWslAuthStoreRecord.test.ts',
  cases: {
    read: {
      id: 'integration.wslSecretService.read',
      title: 'reads only the matching item on the same service connection',
      condition: 'The initial lookup supplies paths and a fake service answers the Python reader.',
      expectedResult: 'The reader checks the current match and reports the value or access error.',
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
