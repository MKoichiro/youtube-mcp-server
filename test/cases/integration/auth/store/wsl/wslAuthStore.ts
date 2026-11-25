import type { CaseSuite } from '#test/cases/types'

/** テスト用の保管庫に対して並行更新し，ロック取得から再読込・保存までを検証する． */
export const wslAuthStoreSuite = {
  testFile: 'test/integration/auth/store/wsl/wslAuthStore.test.ts',
  cases: {
    concurrent: {
      id: 'integration.wslAuthStore.concurrent',
      title: 'retains both registrations across competing updates',
      condition: 'Two updates start together with an empty store and distinct channel IDs.',
      expectedResult:
        'Both succeed. Each writer inherits the store lock and the final record contains both channels.',
    },
  },
} as const satisfies CaseSuite
