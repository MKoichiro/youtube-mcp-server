import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const messageSuite = {
  testFile: 'test/unit/lib/message.test.ts',
  cases: {
    repeatedParameters: {
      id: 'unit.message.repeatedParameters',
      title: 'replaces repeated named parameters and preserves absent placeholders',
      condition:
        'A template repeats a supplied parameter and contains an absent parameter; another message has no placeholders.',
      expectedResult:
        'All supplied placeholders are expanded, absent placeholders remain literal, and plain text is unchanged.',
    },
    parameterConversion: {
      id: 'unit.message.parameterConversion',
      title: 'converts parameter values using String conversion rules',
      condition: 'A supplied value is interpolated into a named placeholder.',
      expectedResult:
        'The replacement matches JavaScript String conversion, including falsy and nullish values.',
      patterns: {
        boolean: {
          label: 'a boolean',
          condition: 'The parameter is false.',
          expectedResult: 'The replacement is "false".',
        },
        null: {
          label: 'null',
          condition: 'The parameter is null.',
          expectedResult: 'The replacement is "null".',
        },
        undefined: {
          label: 'undefined',
          condition: 'The parameter is explicitly undefined.',
          expectedResult: 'The replacement is "undefined".',
        },
        emptyString: {
          label: 'an empty string',
          condition: 'The parameter is an empty string.',
          expectedResult: 'The replacement is an empty string.',
        },
        array: {
          label: 'an array',
          condition: 'The parameter is [1, 2].',
          expectedResult: 'The replacement is "1,2".',
        },
      },
    },
    safeSubstitution: {
      id: 'unit.message.safeSubstitution',
      title: 'does not substitute inherited properties or interpret replacement text as a template',
      condition:
        'Placeholder names refer to inherited properties, and a replacement contains "$&" and another placeholder.',
      expectedResult:
        'Inherited properties are not substituted, and replacement text is not interpreted or expanded again.',
    },
    placeholderNames: {
      id: 'unit.message.placeholderNames',
      title: 'replaces only names starting with an ASCII letter or underscore',
      condition:
        'The template mixes an ASCII identifier with digit-leading, hyphenated, Japanese, and empty placeholder names.',
      expectedResult: 'Only the name beginning with an ASCII letter or underscore is expanded.',
    },
    parameterFailures: {
      id: 'unit.message.parameterFailures',
      title: 'preserves parameter values and propagates errors from reading or stringifying them',
      condition:
        'Parameters are frozen, or reading or stringifying a parameter throws a specific error.',
      expectedResult:
        'Frozen parameters remain unchanged, and the original reading or conversion error propagates unchanged.',
    },
  },
} as const satisfies CaseSuite
