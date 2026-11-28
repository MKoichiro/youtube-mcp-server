import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const loggingConfigSuite = {
  testFile: 'test/unit/logging/config.test.ts',
  cases: {
    // Retain the original IDs to preserve links to past test results.
    configuredLevel: {
      id: 'unit.logger.configuredLevel',
      title: 'normalizes the supplied log level and falls back to info',
      condition: 'readLoggingOptions receives an environment object containing LOG_LEVEL.',
      expectedResult: 'The returned options contain the normalized level or the info fallback.',
      patterns: {
        trimmedDebug: {
          label: 'debug with surrounding whitespace',
          condition: 'LOG_LEVEL is " debug ".',
          expectedResult: 'The returned minimum level is debug.',
        },
        warn: {
          label: 'warn',
          condition: 'LOG_LEVEL is "warn".',
          expectedResult: 'The returned minimum level is warn.',
        },
        error: {
          label: 'error',
          condition: 'LOG_LEVEL is "error".',
          expectedResult: 'The returned minimum level is error.',
        },
        info: {
          label: 'info',
          condition: 'LOG_LEVEL is "info".',
          expectedResult: 'The returned minimum level is info.',
        },
        unsupported: {
          label: 'an unsupported level',
          condition: 'LOG_LEVEL is "invalid".',
          expectedResult: 'The returned minimum level is the info fallback.',
        },
        uppercase: {
          label: 'an uppercase level',
          condition: 'LOG_LEVEL is "DEBUG".',
          expectedResult: 'The returned minimum level is the info fallback.',
        },
        whitespace: {
          label: 'whitespace only',
          condition: 'LOG_LEVEL contains only spaces.',
          expectedResult: 'The returned minimum level is the info fallback.',
        },
        unset: {
          label: 'an unset level',
          condition: 'LOG_LEVEL is undefined.',
          expectedResult: 'The returned minimum level is the info fallback.',
        },
      },
    },
  },
} as const satisfies CaseSuite
