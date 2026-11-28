import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const createDuplicateErrorCheckSuite = {
  testFile: 'test/unit/runtime/createDuplicateErrorCheck.test.ts',
  cases: {
    repeatedError: {
      id: 'unit.createDuplicateErrorCheck.repeatedError',
      title: 'reports the second notification of the same Error as a duplicate',
      condition: 'The same Error object is checked twice.',
      expectedResult: 'The first check returns false and the second returns true.',
    },
    separateErrors: {
      id: 'unit.createDuplicateErrorCheck.separateErrors',
      title: 'treats different Error objects with the same message as separate',
      condition: 'Two Error objects have the same message.',
      expectedResult: 'Both checks return false.',
    },
    nonErrorValues: {
      id: 'unit.createDuplicateErrorCheck.nonErrorValues',
      title: 'does not track values other than Error objects',
      condition: 'The same value is checked twice.',
      expectedResult: 'Both checks return false.',
      patterns: {
        string: {
          label: 'a string',
          condition: 'The value is a string.',
        },
        nullValue: {
          label: 'null',
          condition: 'The value is null.',
        },
        undefinedValue: {
          label: 'undefined',
          condition: 'The value is undefined.',
        },
      },
    },
    independentChecks: {
      id: 'unit.createDuplicateErrorCheck.independentChecks',
      title: 'keeps each check function independent',
      condition: 'Two check functions receive the same Error object.',
      expectedResult: 'Each function treats the Error as its first notification.',
    },
  },
} as const satisfies CaseSuite
