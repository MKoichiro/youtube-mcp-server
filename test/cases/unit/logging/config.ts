import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const loggingConfigSuite = {
  testFile: 'test/unit/logging/config.test.ts',
  cases: {
    // ID は検証履歴との対応を保つため，移動前の値を引き継ぐ．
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
