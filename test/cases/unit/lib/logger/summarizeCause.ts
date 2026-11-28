import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const summarizeCauseSuite = {
  testFile: 'test/unit/lib/logger/summarizeCause.test.ts',
  cases: {
    errorChain: {
      id: 'unit.summarizeCause.errorChain',
      title: 'retains only error names, codes, and causes without modifying the original errors',
      condition:
        'An Error with a string code wraps a TypeError with a numeric code and private additional fields.',
      expectedResult:
        'The summary contains only names, codes, and nested causes; original errors and diagnostic fields remain unchanged.',
    },
    privateGetters: {
      id: 'unit.summarizeCause.privateGetters',
      title: 'does not read the original cause message, stack, or extra properties',
      condition: 'Reading the cause message, stack, or an additional field would throw.',
      expectedResult: 'The summary is produced without reading private getters.',
    },
    nonErrorType: {
      id: 'unit.summarizeCause.nonErrorType',
      title: 'returns only the type for a non-Error cause',
      condition: 'The cause is a non-Error JavaScript value.',
      expectedResult: 'The summary contains only valueType and does not disclose the value.',
      patterns: {
        string: {
          label: 'string',
          condition: 'The cause is a private string.',
          expectedResult: 'valueType is "string".',
        },
        number: {
          label: 'number',
          condition: 'The cause is the number 42.',
          expectedResult: 'valueType is "number".',
        },
        boolean: {
          label: 'boolean',
          condition: 'The cause is false.',
          expectedResult: 'valueType is "boolean".',
        },
        null: {
          label: 'null',
          condition: 'The cause is null.',
          expectedResult: 'valueType is "null".',
        },
        undefined: {
          label: 'undefined',
          condition: 'The cause is undefined.',
          expectedResult: 'valueType is "undefined".',
        },
        object: {
          label: 'object',
          condition: 'The cause is an object with a private message.',
          expectedResult: 'valueType is "object".',
        },
        array: {
          label: 'array',
          condition: 'The cause is an array containing private text.',
          expectedResult: 'valueType is "object".',
        },
        bigint: {
          label: 'BigInt',
          condition: 'The cause is a BigInt value.',
          expectedResult: 'valueType is "bigint".',
        },
        symbol: {
          label: 'Symbol',
          condition: 'The cause is a Symbol with a private description.',
          expectedResult: 'valueType is "symbol".',
        },
        function: {
          label: 'function',
          condition: 'The cause is a function returning private text.',
          expectedResult: 'valueType is "function".',
        },
      },
    },
    explicitUndefinedCause: {
      id: 'unit.summarizeCause.explicitUndefinedCause',
      title: 'distinguishes an own undefined cause from an absent cause',
      condition: 'One error has an own undefined cause, while another has no own cause.',
      expectedResult:
        'An explicit undefined cause is summarized by type; an absent cause remains undefined.',
    },
    inheritedCauseAndInvalidCode: {
      id: 'unit.summarizeCause.inheritedCauseAndInvalidCode',
      title: 'ignores inherited causes and excludes codes other than strings or numbers',
      condition: 'An Error subclass inherits a cause and has an object-valued code.',
      expectedResult:
        'The summary uses undefined for code and cause without following the inherited cause or disclosing the object-valued code.',
    },
    circularCause: {
      id: 'unit.summarizeCause.circularCause',
      title: 'truncates circular causes when revisiting an error',
      condition: 'Two Error instances reference each other through cause.',
      expectedResult:
        'The repeated error is replaced by a circular marker, and the original references remain intact.',
    },
  },
} as const satisfies CaseSuite
