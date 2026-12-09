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
    redactValues: {
      id: 'unit.loggingConfig.redactValues',
      title: 'redacts the configured YouTube and Gemini API keys',
      condition:
        'readLoggingOptions receives YOUTUBE_API_KEY and YOUTUBE_MCP_GEMINI_API_KEY with surrounding whitespace, or without them.',
      expectedResult:
        'The returned redaction values contain each set key trimmed, in YouTube then Gemini order, and omit unset keys.',
      patterns: {
        both: {
          label: 'both keys',
          condition: 'Both keys are set.',
          expectedResult: 'Both trimmed keys are returned.',
        },
        youtubeOnly: {
          label: 'only the YouTube key',
          condition: 'YOUTUBE_MCP_GEMINI_API_KEY is undefined.',
          expectedResult: 'Only the trimmed YouTube key is returned.',
        },
        geminiOnly: {
          label: 'only the Gemini key',
          condition: 'YOUTUBE_API_KEY is undefined.',
          expectedResult: 'Only the trimmed Gemini key is returned.',
        },
        neither: {
          label: 'no keys',
          condition: 'Both keys are undefined.',
          expectedResult: 'No redaction values are returned.',
        },
      },
    },
  },
} as const satisfies CaseSuite
