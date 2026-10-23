import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const genericResultSuite = {
  testFile: 'test/unit/lib/genericResult.test.ts',
  cases: {
    applicationFailureValue: {
      id: 'unit.genericResult.applicationFailureValue',
      title: 'preserves an application-defined failure value',
      condition: 'The application supplies a plain object as its failure value.',
      expectedResult: 'failure returns { ok: false, error } and preserves the object reference.',
    },
    existingError: {
      id: 'unit.genericResult.existingError',
      title: 'retains an existing error and its original stack',
      condition: 'The application supplies an existing TypeError.',
      expectedResult: 'failure retains the error reference and its original stack.',
    },
  },
} as const satisfies CaseSuite
