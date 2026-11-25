import type { CaseSuite } from '#test/cases/types'

/** 保管庫の読み出し・書き込み・排他操作が共有する型を検証する． */
export const authStoreSuite = {
  testFile: 'test/unit/auth/store/authStore.test.ts',
  cases: {
    records: {
      id: 'unit.authStore.records',
      title: 'exposes a reader and a write lock on the store',
      condition: 'TypeScript checks the store and its record access functions.',
      expectedResult:
        'Reads return a JSON string or null in an application result. Writes take a string and return a void application result.',
    },
    lock: {
      id: 'unit.authStore.lock',
      title: 'uses the same application result for the lock and its operation',
      condition: 'TypeScript checks the operation accepted by the write lock.',
      expectedResult:
        'The operation receives the reader and writer. Both the operation and the lock return a promise of a void application result.',
    },
    legacyFailures: {
      id: 'unit.authStore.legacyFailures',
      title: 'rejects string failures from reads, writes and locked operations',
      condition: 'A failure carries a legacy string reason.',
      expectedResult:
        'A locked read, an unavailable write and a registration change cannot return their reasons as strings.',
    },
  },
} as const satisfies CaseSuite
