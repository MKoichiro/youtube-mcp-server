import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const formatRecordSuite = {
  testFile: 'test/unit/logging/formatRecord.test.ts',
  cases: {
    messageParameters: {
      id: 'unit.logger.messageParameters',
      title: 'formats named parameters in a normal message and an explicit error message',
      condition: 'Normal and error records provide explicit message templates and parameters.',
      expectedResult: 'Named parameters are expanded in both message templates.',
    },
    singleExpansion: {
      id: 'unit.logger.singleExpansion',
      title:
        'does not expand an application error message twice and reuses its parameters for overrides',
      condition:
        'An AppError message already contains replacement-like text, and an override template omits explicit params.',
      expectedResult:
        'The existing error message is not expanded twice; the override uses the error params once.',
    },
    parameterOverride: {
      id: 'unit.logger.parameterOverride',
      title:
        'replaces all error parameters with explicit params without modifying the original error',
      condition:
        'An AppError receives partial and empty explicit parameter overrides in separate records.',
      expectedResult:
        'Explicit params replace rather than merge error params, while the original error params and message remain unchanged.',
    },
    validationDetails: {
      id: 'unit.logger.validationDetails',
      title: 'returns structured validation details separately from the fixed error message',
      condition: 'A response validation AppError contains multiple structured details.',
      expectedResult:
        'The details remain structured in variables and the log message uses the fixed public error message.',
    },
    duration: {
      id: 'unit.logger.duration',
      title: 'normalizes durations in the returned record',
      condition: 'A log record receives a numeric duration.',
      expectedResult:
        'Finite nonnegative durations are preserved, negative durations are clamped, and nonfinite durations become undefined.',
      patterns: {
        positive: {
          label: 'a finite positive duration',
          condition: 'durationMs is 1.5.',
          expectedResult: 'durationMs is returned as 1.5.',
        },
        zero: {
          label: 'zero duration',
          condition: 'durationMs is 0.',
          expectedResult: 'durationMs is returned as 0.',
        },
        negative: {
          label: 'a finite negative duration',
          condition: 'durationMs is -3.',
          expectedResult: 'durationMs is returned as 0.',
        },
        nan: {
          label: 'NaN duration',
          condition: 'durationMs is NaN.',
          expectedResult: 'durationMs is undefined.',
        },
        positiveInfinity: {
          label: 'positive infinity',
          condition: 'durationMs is Infinity.',
          expectedResult: 'durationMs is undefined.',
        },
        negativeInfinity: {
          label: 'negative infinity',
          condition: 'durationMs is -Infinity.',
          expectedResult: 'durationMs is undefined.',
        },
      },
    },
  },
} as const satisfies CaseSuite
