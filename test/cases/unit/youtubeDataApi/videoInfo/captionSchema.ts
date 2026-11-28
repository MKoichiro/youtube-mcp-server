import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const captionSchemaSuite = {
  testFile: 'test/unit/youtubeDataApi/videoInfo/captionSchema.test.ts',
  cases: {
    validCaption: {
      id: 'unit.captionSchema.validCaption',
      title: 'converts caption strings to booleans',
      condition: 'The caption value is one of the two strings that the API returns.',
      expectedResult: 'Succeeds and returns the matching boolean.',
      patterns: {
        trueString: {
          label: '"true"',
          condition: 'The caption value is "true".',
          expectedResult: 'Succeeds with true.',
        },
        falseString: {
          label: '"false"',
          condition: 'The caption value is "false".',
          expectedResult: 'Succeeds with false.',
        },
      },
    },
    absentCaption: {
      id: 'unit.captionSchema.absentCaption',
      title: 'preserves absent caption values',
      condition: 'The caption value is absent.',
      expectedResult: 'Succeeds and preserves the original nullish value.',
      patterns: {
        undefined: {
          label: 'undefined',
          condition: 'The caption value is undefined.',
        },
        null: {
          label: 'null',
          condition: 'The caption value is null.',
        },
      },
    },
    invalidValue: {
      id: 'unit.captionSchema.invalidValue',
      title: 'rejects values other than the two caption strings',
      condition: 'The caption value is neither "true" nor "false".',
      expectedResult: 'Fails with one root issue: Expected "true", "false", or null.',
      patterns: {
        booleanTrue: {
          label: 'boolean true',
          condition: 'The caption value is the boolean true.',
        },
        booleanFalse: {
          label: 'boolean false',
          condition: 'The caption value is the boolean false.',
        },
        capitalized: {
          label: 'capitalized string',
          condition: 'The caption value is "True".',
        },
        uppercase: {
          label: 'uppercase string',
          condition: 'The caption value is "FALSE".',
        },
        empty: {
          label: 'empty string',
          condition: 'The caption value is an empty string.',
        },
        surroundingSpace: {
          label: 'surrounding spaces',
          condition: 'The caption value is "true" with surrounding spaces.',
        },
        numericString: {
          label: 'numeric string',
          condition: 'The caption value is "1".',
        },
        number: {
          label: 'number',
          condition: 'The caption value is the number 1.',
        },
      },
    },
  },
} as const satisfies CaseSuite
