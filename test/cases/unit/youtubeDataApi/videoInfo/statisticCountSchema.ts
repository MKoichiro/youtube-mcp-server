import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const statisticCountSchemaSuite = {
  testFile: 'test/unit/youtubeDataApi/videoInfo/statisticCountSchema.test.ts',
  cases: {
    validCount: {
      id: 'unit.statisticCountSchema.validCount',
      title: 'keeps unsigned 64-bit decimal strings unchanged',
      condition: 'The count is a non-empty ASCII decimal string within the uint64 range.',
      expectedResult: 'Succeeds and returns the same string without numeric conversion.',
      patterns: {
        zero: {
          label: 'zero',
          condition: 'The count is "0".',
        },
        ordinary: {
          label: 'an ordinary count',
          condition: 'The count is "12345".',
        },
        aboveSafeInteger: {
          label: 'a count above the safe integer limit',
          condition:
            'The count is 9007199254740993, which a JavaScript number cannot represent exactly.',
          expectedResult: 'Succeeds with the original digits without rounding.',
        },
        uint64Maximum: {
          label: 'the uint64 maximum',
          condition: 'The count is 18446744073709551615.',
        },
        leadingZeros: {
          label: 'leading zeros',
          condition: 'The count is "007".',
          expectedResult: 'Succeeds and keeps the leading zeros.',
        },
      },
    },
    outOfRange: {
      id: 'unit.statisticCountSchema.outOfRange',
      title: 'rejects decimal strings above the uint64 maximum',
      condition: 'The count contains only digits but exceeds the uint64 maximum.',
      expectedResult:
        'Fails with one root issue: Expected a value within the unsigned 64-bit integer range.',
      patterns: {
        justAboveUint64Maximum: {
          label: 'one above the uint64 maximum',
          condition: 'The count is 18446744073709551616.',
        },
        veryLongDigits: {
          label: 'a 400-digit count',
          condition: 'The count consists of 400 nines.',
        },
      },
    },
    invalidFormat: {
      id: 'unit.statisticCountSchema.invalidFormat',
      title: 'rejects strings that are not plain decimal digits',
      condition: 'The count is a string containing characters other than ASCII digits.',
      expectedResult:
        'Fails with one root issue: Expected a non-negative decimal integer string, without a range check.',
      patterns: {
        empty: {
          label: 'empty string',
          condition: 'The count is an empty string.',
        },
        negative: {
          label: 'negative sign',
          condition: 'The count is "-1".',
        },
        positiveSign: {
          label: 'positive sign',
          condition: 'The count is "+1".',
        },
        fraction: {
          label: 'fraction',
          condition: 'The count is "1.5".',
        },
        exponent: {
          label: 'exponent',
          condition: 'The count is "1e3".',
        },
        hexadecimal: {
          label: 'hexadecimal prefix',
          condition: 'The count is "0x10".',
        },
        leadingSpace: {
          label: 'leading space',
          condition: 'The count has a leading space.',
        },
        trailingLineFeed: {
          label: 'trailing line feed',
          condition: 'The count ends with a line feed.',
        },
        fullWidthDigits: {
          label: 'full-width digits',
          condition: 'The count uses full-width digits.',
        },
        malformedLargeNumber: {
          label: 'a very large number with trailing text',
          condition: 'A 400-digit count is followed by a letter.',
          expectedResult: 'Reports only the format explanation without a BigInt exception.',
        },
      },
    },
    invalidType: {
      id: 'unit.statisticCountSchema.invalidType',
      title: 'rejects non-string counts without coercion',
      condition: 'The count is not a string, including null and undefined.',
      expectedResult: 'Fails with one root issue: Expected a string.',
      patterns: {
        number: {
          label: 'number',
          condition: 'The count is the number 12.',
        },
        bigint: {
          label: 'bigint',
          condition: 'The count is the bigint 12n.',
        },
        boolean: {
          label: 'boolean',
          condition: 'The count is a boolean.',
        },
        null: {
          label: 'null',
          condition: 'The count is null. Schemas that use this one decide how to handle it.',
        },
        undefined: {
          label: 'undefined',
          condition: 'The count is undefined. Schemas that use this one decide how to handle it.',
        },
        array: {
          label: 'array',
          condition: 'The count is an array containing a digit string.',
        },
      },
    },
  },
} as const satisfies CaseSuite
