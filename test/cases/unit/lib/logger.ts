import type { CaseSuite } from '../../types.ts'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const loggerSuite = {
  testFile: 'test/unit/lib/logger.test.ts',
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
      title: 'logs structured validation details separately from the fixed error message',
      condition: 'A response validation AppError contains multiple structured details.',
      expectedResult:
        'The details remain structured in variables and the log message uses the fixed public error message.',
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
    duration: {
      id: 'unit.logger.duration',
      title: 'normalizes recorded durations',
      condition: 'A log record receives a numeric duration.',
      expectedResult:
        'Finite nonnegative durations are preserved, negative durations are clamped, and nonfinite durations are omitted.',
      patterns: {
        positive: {
          label: 'a finite positive duration',
          condition: 'durationMs is 1.5.',
          expectedResult: 'durationMs is recorded as 1.5.',
        },
        zero: {
          label: 'zero duration',
          condition: 'durationMs is 0.',
          expectedResult: 'durationMs is recorded as 0.',
        },
        negative: {
          label: 'a finite negative duration',
          condition: 'durationMs is -3.',
          expectedResult: 'durationMs is recorded as 0.',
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
    configuredLevel: {
      id: 'unit.logger.configuredLevel',
      title: 'reads the configured log level once',
      condition: 'LOG_LEVEL is set before the first record and changed after initialization.',
      expectedResult:
        'The initial setting is normalized once and reused without reinitializing Pino.',
      patterns: {
        trimmedDebug: {
          label: 'debug with surrounding whitespace',
          condition: 'LOG_LEVEL is " debug ".',
          expectedResult: 'Pino is initialized once with level debug.',
        },
        warn: {
          label: 'warn',
          condition: 'LOG_LEVEL is "warn".',
          expectedResult: 'Pino is initialized once with level warn.',
        },
        error: {
          label: 'error',
          condition: 'LOG_LEVEL is "error".',
          expectedResult: 'Pino is initialized once with level error.',
        },
        info: {
          label: 'info',
          condition: 'LOG_LEVEL is "info".',
          expectedResult: 'Pino is initialized once with level info.',
        },
        unsupported: {
          label: 'an unsupported level',
          condition: 'LOG_LEVEL is "invalid".',
          expectedResult: 'Pino is initialized once with fallback level info.',
        },
        uppercase: {
          label: 'an uppercase level',
          condition: 'LOG_LEVEL is "DEBUG".',
          expectedResult: 'Pino is initialized once with fallback level info.',
        },
        whitespace: {
          label: 'whitespace only',
          condition: 'LOG_LEVEL contains only spaces.',
          expectedResult: 'Pino is initialized once with fallback level info.',
        },
        unset: {
          label: 'an unset level',
          condition: 'LOG_LEVEL is undefined.',
          expectedResult: 'Pino is initialized once with fallback level info.',
        },
      },
    },
    serializationFailure: {
      id: 'unit.logger.serializationFailure',
      title: 'drops only the record whose serialization fails',
      condition:
        'Pino throws synchronously while serializing the first record, then accepts another.',
      expectedResult:
        'The caller sees no exception, both writes are attempted, and the destination is not destroyed.',
    },
    initializationFailure: {
      id: 'unit.logger.initializationFailure',
      title: 'does not retry initialization after destination creation fails',
      condition: 'Destination construction throws before two log calls and shutdown.',
      expectedResult:
        'The caller sees no exception, shutdown completes, and destination construction is attempted only once.',
    },
    retryAndOutputFailure: {
      id: 'unit.logger.retryAndOutputFailure',
      title: 'bounds retries and disables output after an error even if Pino replaced destroy',
      condition:
        'EAGAIN retries reach their limit, drain resets the counter, and an output error occurs after destroy is replaced.',
      expectedResult:
        'Retries are bounded and reset on drain; the original destroy method stops output, further retries fail, and later records are ignored.',
    },
    shutdownFinish: {
      id: 'unit.logger.shutdownFinish',
      title: 'stops accepting records and waits for finish',
      condition: 'Shutdown begins after a record while the destination finish event is delayed.',
      expectedResult:
        'Repeated shutdown returns the same Promise, new records are ignored, and completion waits for finish with one end call.',
    },
    abortDestroyFailure: {
      id: 'unit.logger.abortDestroyFailure',
      title: 'settles a pending shutdown even if destroying the destination throws',
      condition:
        'Abort is called repeatedly during pending shutdown and destination destruction throws.',
      expectedResult:
        'Abort does not throw, destruction is attempted once, and pending shutdown settles.',
    },
    shutdownEndFailure: {
      id: 'unit.logger.shutdownEndFailure',
      title: 'destroys the destination and completes shutdown when end throws synchronously',
      condition: 'The destination end method throws synchronously during shutdown.',
      expectedResult:
        'The destination is destroyed, shutdown resolves, and later records are ignored.',
    },
    shutdownClose: {
      id: 'unit.logger.shutdownClose',
      title: 'resolves pending shutdown on close without receiving finish',
      condition: 'The destination emits close during shutdown without a finish event.',
      expectedResult: 'Pending shutdown resolves and subsequent records are ignored.',
    },
    abortBeforeInitialization: {
      id: 'unit.logger.abortBeforeInitialization',
      title: 'never initializes when aborted before the first log or when logging afterward',
      condition: 'Abort is called twice before the first record, followed by logging and shutdown.',
      expectedResult: 'No destination is ever initialized.',
    },
    shutdownBeforeInitialization: {
      id: 'unit.logger.shutdownBeforeInitialization',
      title: 'never initializes after shutdown',
      condition: 'Shutdown completes before the first record, followed by a log call.',
      expectedResult: 'No destination is ever initialized.',
    },
  },
} as const satisfies CaseSuite
