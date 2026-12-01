import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const genericResultSuite = {
  testFile: 'test/unit/lib/genericResult.test.ts',
  cases: {
    failureDataType: {
      id: 'unit.genericResult.failureDataType',
      title: 'types optional failure data independently of the success value',
      condition:
        'The success value is a number. Failures use the default type or allow an array of strings.',
      expectedResult:
        'Only the selected failure type accepts the array. Both allow omission, and the default rejects explicit undefined.',
    },
    failureReturnType: {
      id: 'unit.genericResult.failureReturnType',
      title: 'requires data only when the argument type excludes undefined',
      condition: 'The data type is a number, a string or undefined, unknown, or undefined alone.',
      expectedResult:
        'Defined data is required. A possibly undefined argument permits omission. An explicit undefined property is excluded.',
    },
    absentData: {
      id: 'unit.genericResult.absentData',
      title: 'omits the data property for a missing or undefined argument',
      condition: 'The same error is passed alone and with an explicit undefined second argument.',
      expectedResult: 'Both results contain only ok and the original error.',
    },
    definedData: {
      id: 'unit.genericResult.definedData',
      title: 'keeps defined failure data and the original error',
      condition: 'The second argument is a falsy value or an empty array.',
      expectedResult: 'The data property contains the supplied value, preserving array identity.',
      patterns: {
        null: { label: 'null', condition: 'The failure data is null.' },
        false: { label: 'false', condition: 'The failure data is false.' },
        zero: { label: 'zero', condition: 'The failure data is zero.' },
        emptyString: { label: 'empty string', condition: 'The failure data is an empty string.' },
        emptyArray: { label: 'empty array', condition: 'The failure data is an empty array.' },
      },
    },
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
