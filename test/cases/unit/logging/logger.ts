import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const loggerSuite = {
  testFile: 'test/unit/logging/logger.test.ts',
  cases: {
    selectedFields: {
      id: 'unit.logger.selectedFields',
      title: 'selects known fields and preserves application error messages at the selected level',
      condition:
        'A warn record receives an AppError, operation fields, and an unrecognized secret field; error is also called explicitly.',
      expectedResult:
        'Known fields and structured error details are logged at the selected levels, the secret field is omitted, and the original cause remains unchanged.',
    },
    explicitLevel: {
      id: 'unit.logger.explicitLevel',
      title: 'records AppError at the explicitly selected level',
      condition:
        'An AppError recommending warn is passed to info; error is called without an error object.',
      expectedResult:
        'The explicitly selected methods are used, and a plain error record uses its event as its message.',
    },
    eventFallback: {
      id: 'unit.logger.eventFallback',
      title:
        'formats event when no explicit message is provided and preserves event as an identifier',
      condition:
        'A record omits its message while its event contains a placeholder; another supplies an empty message.',
      expectedResult:
        'The fallback message is formatted without changing the event identifier, and an explicit empty message is preserved.',
    },
    normalCallsite: {
      id: 'unit.logger.normalCallsite',
      title: 'captures the logging callsite for normal records',
      condition: 'A normal info record is emitted from the test.',
      expectedResult:
        'The record source and stack identify the calling test file and include numeric line and column positions.',
    },
    disabledLevel: {
      id: 'unit.logger.disabledLevel',
      title: 'skips stack capture and message formatting for disabled levels',
      condition:
        'The requested level is disabled and a message parameter has an observable getter.',
      expectedResult: 'Neither stack capture, parameter reading, nor log output occurs.',
    },
    interleavedContext: {
      id: 'unit.logger.interleavedContext',
      title: 'keeps interleaved asynchronous operations isolated and restores the outer scope',
      condition:
        'Two asynchronous tool operations interleave before logging outside either operation.',
      expectedResult:
        'Each operation retains its own context ID and tool name, and the outside record has no leaked context.',
    },
    nestedContext: {
      id: 'unit.logger.nestedContext',
      title: 'restores the outer context after a nested operation throws synchronously',
      condition: 'An inner logging context throws synchronously inside an outer context.',
      expectedResult:
        'The original error and outer return value are retained, the outer context resumes, and no context leaks outside.',
    },
    callbackPromise: {
      id: 'unit.logger.callbackPromise',
      title: 'preserves the callback Promise and its rejection reason',
      condition:
        'A logging context callback returns an already rejected Promise without emitting logs.',
      expectedResult:
        'The exact Promise and rejection reason are preserved, and no destination is initialized.',
    },
    parameterReadFailure: {
      id: 'unit.logger.parameterReadFailure',
      title: 'accepts subsequent logs after reading a parameter fails',
      condition: 'A message parameter getter throws before a subsequent valid record.',
      expectedResult:
        'The invalid record is dropped without throwing, the valid record is written, and the destination remains active.',
    },
    lazyConfiguration: {
      id: 'unit.logger.lazyConfiguration',
      title: 'reads the environment at the first log and reuses the resulting configuration',
      condition:
        'LOG_LEVEL changes from warn before import to debug before the first record, then to error after initialization.',
      expectedResult:
        'Import creates no destination or Pino logger; the first record initializes both once with level debug, which remains unchanged.',
    },
  },
} as const satisfies CaseSuite
