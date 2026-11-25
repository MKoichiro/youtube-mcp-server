import type { CaseSuite } from '#test/cases/types'

/** 連携記録を読み書きせず，実行中の OS に合わせて保管庫を選択することを検証する． */
export const resolveAuthStoreSuite = {
  testFile: 'test/unit/auth/store/resolveAuthStore.test.ts',
  cases: {
    platform: {
      id: 'unit.resolveAuthStore.platform',
      title: 'selects the auth store without reading a record or acquiring a lock',
      condition: 'The runtime platform determines which store is available.',
      expectedResult:
        'Selects the matching store or returns an AppError without accessing storage.',
      patterns: {
        windows: {
          label: 'Windows',
          condition: 'The Node.js platform is win32.',
          expectedResult: 'Creates the Windows store and returns it without reading or locking.',
        },
        linux: {
          label: 'Linux',
          condition: 'The Node.js platform is linux, as on WSL2.',
          expectedResult: 'Returns the Secret Service store without reading or locking.',
        },
        unsupported: {
          label: 'unsupported platform',
          condition: 'The Node.js platform is darwin.',
          expectedResult:
            'Returns AUTH_STORE_UNAVAILABLE (3204) without creating or accessing a store.',
        },
      },
    },
  },
} as const satisfies CaseSuite
