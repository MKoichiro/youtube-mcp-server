import type { CaseSuite } from '#test/cases/types'

/** Run concurrent store updates and verify locking, reloading and persistence. */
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
