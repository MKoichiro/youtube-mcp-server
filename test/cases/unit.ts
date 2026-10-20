import type { CaseCatalog } from './types.ts'

// 単体テストの説明を対象別に集約する．実行用の入力・期待値は各テストに置く．
// ID と patterns のキーは，文章や表示順を変更する場合も維持する．
const unitLibCases = {
  message: {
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
        title:
          'does not substitute inherited properties or interpret replacement text as a template',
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
  },
  summarizeCause: {
    testFile: 'test/unit/lib/summarizeCause.test.ts',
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
  },
  validation: {
    testFile: 'test/unit/lib/validation.test.ts',
    cases: {
      pathFormatting: {
        id: 'unit.validation.pathFormatting',
        title: 'formats relative paths with their parent paths',
        condition: 'A relative path is formatted with an omitted, empty, or non-empty parent path.',
        expectedResult: 'The display path follows the root marker and dot-joining rules.',
        patterns: {
          rootWithoutParent: {
            label: 'an empty path without a parent',
            condition: 'The path is empty and parentPath is undefined.',
            expectedResult: 'The result is "$".',
          },
          rootWithParent: {
            label: 'an empty path with a parent',
            condition: 'The path is empty and parentPath is "$.items".',
            expectedResult: 'The result is "$.items".',
          },
          rootWithEmptyParent: {
            label: 'an empty path with an empty parent',
            condition: 'The path and parentPath are both empty.',
            expectedResult: 'The result is an empty string.',
          },
          relativeWithoutParent: {
            label: 'a relative path without a parent',
            condition: 'The path is [0, "width"] and parentPath is undefined.',
            expectedResult: 'The result is "0.width".',
          },
          relativeWithEmptyParent: {
            label: 'a relative path with an empty parent',
            condition: 'The path is [0, "width"] and parentPath is empty.',
            expectedResult: 'The result is "0.width".',
          },
          nestedFromRoot: {
            label: 'a nested path from the root',
            condition: 'The path is ["items", 0, "snippet"] and parentPath is "$".',
            expectedResult: 'The result is "$.items.0.snippet".',
          },
          relativeWithParent: {
            label: 'a relative path with a parent',
            condition: 'The path is [0, "width"] and parentPath is "$.thumbnails".',
            expectedResult: 'The result is "$.thumbnails.0.width".',
          },
        },
      },
      pathImmutability: {
        id: 'unit.validation.pathImmutability',
        title: 'stringifies keys without modifying the input path array',
        condition: 'A frozen path contains a dotted key, a Symbol, and an array index.',
        expectedResult:
          'Keys are stringified and joined without JSONPath escaping or modifying the input path.',
      },
      orderedDetails: {
        id: 'unit.validation.orderedDetails',
        title:
          'preserves issue order and multiple issues at the same path without adding a summary',
        condition: 'Zod reports multiple issues, including two at the same path.',
        expectedResult:
          'All issues remain in order with their individual messages and formatted paths; no summary is added.',
      },
      rootDetails: {
        id: 'unit.validation.rootDetails',
        title: 'uses the parent path for root issues and defaults to the root marker when omitted',
        condition: 'A root issue is formatted with and without a parent path.',
        expectedResult: 'The detail path is the supplied parent or "$" when omitted.',
      },
      emptyDetails: {
        id: 'unit.validation.emptyDetails',
        title: 'returns an empty array when there are no issues',
        condition: 'The Zod error contains no issues.',
        expectedResult: 'The returned details array is empty.',
      },
      detailsImmutability: {
        id: 'unit.validation.detailsImmutability',
        title: 'keeps the original issues unchanged when returned details are modified',
        condition: 'A caller changes a returned detail object.',
        expectedResult: 'Original Zod issues and subsequent detail conversions remain unchanged.',
      },
    },
  },
  createAppError: {
    testFile: 'test/unit/lib/createAppError.test.ts',
    cases: {
      independentDefinitions: {
        id: 'unit.createAppError.independentDefinitions',
        title: 'keeps separate definitions and constructors independent',
        condition:
          'Two generated error classes define REQUEST_FAILED with different codes, levels, and templates.',
        expectedResult:
          "Each instance belongs only to its own generated class and uses that class's code, level, and formatted message.",
      },
      inferredTypes: {
        id: 'unit.createAppError.inferredTypes',
        title: 'infers the allowed names and levels from each definition',
        condition: 'Storage and delivery error classes have different declared names and levels.',
        expectedResult:
          'Constructor names and instance levels are inferred as the exact literal unions from each definition.',
      },
    },
  },
  genericResult: {
    testFile: 'test/unit/lib/genericResult.test.ts',
    cases: {
      applicationFailureValue: {
        id: 'unit.genericResult.applicationFailureValue',
        title: 'preserves an application-defined failure value',
        condition: 'The application supplies a plain object as its failure value.',
        expectedResult: 'failure returns { ok: false, error } and preserves the object reference.',
      },
      existingError: {
        id: 'unit.genericResult.existingError',
        title: 'retains an existing error and its original stack',
        condition: 'The application supplies an existing TypeError.',
        expectedResult: 'failure retains the error reference and its original stack.',
      },
    },
  },
  errors: {
    testFile: 'test/unit/lib/errors.test.ts',
    cases: {
      nativeCause: {
        id: 'unit.errors.nativeCause',
        title: 'retains a native cause without exposing it in the public message',
        condition: 'A body error wraps an Error containing a private response and API key.',
        expectedResult:
          'The wrapper retains the original cause and stack, exposes code 3004, and uses only the fixed public message.',
      },
      nonErrorCause: {
        id: 'unit.errors.nonErrorCause',
        title: 'preserves non-Error causes without formatting them',
        condition: 'UNEXPECTED_ERROR receives an explicit non-Error cause.',
        expectedResult:
          'The own cause property preserves the exact value, while the public message and code remain fixed.',
        patterns: {
          string: {
            label: 'a string cause',
            condition: 'The cause is private thrown text.',
          },
          number: {
            label: 'a numeric cause',
            condition: 'The cause is the number 42.',
          },
          boolean: {
            label: 'a boolean cause',
            condition: 'The cause is false.',
          },
          null: {
            label: 'a null cause',
            condition: 'The cause is null.',
          },
          undefined: {
            label: 'an explicit undefined cause',
            condition: 'The cause is explicitly undefined.',
          },
        },
      },
      formattedParameters: {
        id: 'unit.errors.formattedParameters',
        title: 'formats named parameters and keeps other parameters available for logging',
        condition: 'An HTTP error receives a status and an additional retry delay.',
        expectedResult:
          'The message uses HTTP 403, code 3003 and level warn are exposed, and the complete params object is retained.',
      },
      constructionSite: {
        id: 'unit.errors.constructionSite',
        title: 'captures the construction site without including the AppError constructor',
        condition: 'A named function constructs an AppError.',
        expectedResult:
          'The first stack frame identifies the caller and excludes the AppError constructor.',
      },
      timeoutCause: {
        id: 'unit.errors.timeoutCause',
        title: 'reports the timeout while keeping its original abort cause separate',
        condition:
          'A timeout error receives a 10000 ms duration and a DOMException containing a private URL.',
        expectedResult:
          'The public message contains only the duration, code is 3001, and the abort cause remains available separately.',
      },
      independentDefaults: {
        id: 'unit.errors.independentDefaults',
        title: 'creates independent default parameters without an own cause',
        condition: 'Two input errors are created without options.',
        expectedResult: 'Each has its own empty params object and no own cause property.',
      },
      fixedMessage: {
        id: 'unit.errors.fixedMessage',
        title: 'keeps the message fixed when the retained parameters change',
        condition: 'The retained HTTP status parameter is changed after construction.',
        expectedResult:
          'params reflects the mutation, but the public message remains fixed at HTTP 403.',
      },
      missingPlaceholder: {
        id: 'unit.errors.missingPlaceholder',
        title: 'preserves missing placeholders without inventing parameter values',
        condition: 'An HTTP error receives a retry delay without httpStatus.',
        expectedResult:
          'The httpStatus placeholder remains literal and the supplied params are retained.',
      },
      structuredDetails: {
        id: 'unit.errors.structuredDetails',
        title: 'retains structured validation details separately from the fixed public message',
        condition: 'A response validation error receives structured detail paths and messages.',
        expectedResult:
          'The public message stays fixed and the original params and details references are preserved.',
      },
      formattingFailure: {
        id: 'unit.errors.formattingFailure',
        title: 'propagates a parameter formatting error unchanged',
        condition: 'String conversion of the httpStatus parameter throws.',
        expectedResult: 'The original conversion error propagates unchanged.',
      },
      classification: {
        id: 'unit.errors.classification',
        title: 'exposes the configured error code and level',
        condition: 'An application error is constructed for a configured classification.',
        expectedResult:
          'The name, public code, and recommended level match the independent expected mapping.',
        patterns: {
          missingApiKey: {
            label: 'CONFIG_MISSING_API_KEY',
            condition: 'The name is CONFIG_MISSING_API_KEY.',
            expectedResult: 'The code is 1001 and level is error.',
          },
          invalidVideo: {
            label: 'INPUT_INVALID_VIDEO',
            condition: 'The name is INPUT_INVALID_VIDEO.',
            expectedResult: 'The code is 2001 and level is info.',
          },
          unsupportedProtocol: {
            label: 'INPUT_UNSUPPORTED_PROTOCOL',
            condition: 'The name is INPUT_UNSUPPORTED_PROTOCOL.',
            expectedResult: 'The code is 2002 and level is info.',
          },
          unsupportedHost: {
            label: 'INPUT_UNSUPPORTED_HOST',
            condition: 'The name is INPUT_UNSUPPORTED_HOST.',
            expectedResult: 'The code is 2003 and level is info.',
          },
          unsupportedUrl: {
            label: 'INPUT_UNSUPPORTED_URL',
            condition: 'The name is INPUT_UNSUPPORTED_URL.',
            expectedResult: 'The code is 2004 and level is info.',
          },
          invalidVideoId: {
            label: 'INPUT_INVALID_VIDEO_ID',
            condition: 'The name is INPUT_INVALID_VIDEO_ID.',
            expectedResult: 'The code is 2005 and level is info.',
          },
          timeout: {
            label: 'YOUTUBE_TIMEOUT',
            condition: 'The name is YOUTUBE_TIMEOUT.',
            expectedResult: 'The code is 3001 and level is warn.',
          },
          networkError: {
            label: 'YOUTUBE_NETWORK_ERROR',
            condition: 'The name is YOUTUBE_NETWORK_ERROR.',
            expectedResult: 'The code is 3002 and level is warn.',
          },
          httpError: {
            label: 'YOUTUBE_HTTP_ERROR',
            condition: 'The name is YOUTUBE_HTTP_ERROR.',
            expectedResult: 'The code is 3003 and level is warn.',
          },
          bodyError: {
            label: 'YOUTUBE_BODY_ERROR',
            condition: 'The name is YOUTUBE_BODY_ERROR.',
            expectedResult: 'The code is 3004 and level is warn.',
          },
          unavailable: {
            label: 'VIDEO_UNAVAILABLE',
            condition: 'The name is VIDEO_UNAVAILABLE.',
            expectedResult: 'The code is 3005 and level is info.',
          },
          invalidResponse: {
            label: 'YOUTUBE_RESPONSE_INVALID',
            condition: 'The name is YOUTUBE_RESPONSE_INVALID.',
            expectedResult: 'The code is 3006 and level is error.',
          },
          unexpectedError: {
            label: 'UNEXPECTED_ERROR',
            condition: 'The name is UNEXPECTED_ERROR.',
            expectedResult: 'The code is 9001 and level is error.',
          },
          mcpRuntimeError: {
            label: 'MCP_RUNTIME_ERROR',
            condition: 'The name is MCP_RUNTIME_ERROR.',
            expectedResult: 'The code is 9002 and level is error.',
          },
        },
      },
    },
  },
  result: {
    testFile: 'test/unit/lib/result.test.ts',
    cases: {
      successfulValue: {
        id: 'unit.result.successfulValue',
        title: 'preserves successful values',
        condition: 'A falsy or nullish value is wrapped as a success.',
        expectedResult: 'The result is exactly { ok: true, data } with the original value.',
        patterns: {
          zero: {
            label: 'zero',
            condition: 'The success value is 0.',
          },
          false: {
            label: 'false',
            condition: 'The success value is false.',
          },
          emptyString: {
            label: 'an empty string',
            condition: 'The success value is an empty string.',
          },
          null: {
            label: 'null',
            condition: 'The success value is null.',
          },
          undefined: {
            label: 'undefined',
            condition: 'The success value is undefined.',
          },
        },
      },
      successReference: {
        id: 'unit.result.successReference',
        title: 'retains the original object without cloning or changing it',
        condition: 'A frozen video object is wrapped as a success.',
        expectedResult: 'The result retains the original object without cloning or mutation.',
      },
      classifiedFailure: {
        id: 'unit.result.classifiedFailure',
        title:
          'creates the classified error at the detection site and preserves its original cause',
        condition:
          'A named detection function wraps a timeout with parameters and an existing cause.',
        expectedResult:
          'The failure has the expected classification, message, params, and cause; its first stack frame identifies detection rather than helper construction.',
      },
      fixedFailure: {
        id: 'unit.result.fixedFailure',
        title: 'accepts a fixed-message failure without options',
        condition: 'INPUT_INVALID_VIDEO is wrapped without options.',
        expectedResult:
          'The failure has the expected name, empty params, and no own cause property.',
      },
      explicitFailureCause: {
        id: 'unit.result.explicitFailureCause',
        title: 'preserves explicitly provided failure causes',
        condition: 'UNEXPECTED_ERROR is wrapped with an explicit JavaScript cause.',
        expectedResult:
          'The original cause is retained as an own property and the public message remains fixed.',
        patterns: {
          null: {
            label: 'a null cause',
            condition: 'The explicit cause is null.',
          },
          undefined: {
            label: 'an undefined cause',
            condition: 'The explicit cause is undefined.',
          },
          string: {
            label: 'a string cause',
            condition: 'The explicit cause is private thrown text.',
          },
          object: {
            label: 'an object cause',
            condition: 'The explicit cause is an object with private detail.',
          },
        },
      },
    },
  },
  createLogging: {
    testFile: 'test/unit/lib/createLogging.test.ts',
    cases: {
      lazyConfiguration: {
        id: 'unit.createLogging.lazyConfiguration',
        title: 'reads injected settings lazily once and delegates record formatting',
        condition:
          'Logging is created, injected settings change before the first log, and two records are emitted.',
        expectedResult:
          'Settings and destination are initialized once at first use; records are delegated to the injected formatter with the supplied fields.',
      },
      customLevelsAndCallsite: {
        id: 'unit.createLogging.customLevelsAndCallsite',
        title: 'supports a different level set and protects the original event and callsite',
        condition:
          'Logging is configured for trace and error; its formatter attempts to replace reserved event and source fields.',
        expectedResult:
          'Only the configured methods and types are exposed, and records retain the original event and actual callsite.',
      },
      instanceIsolation: {
        id: 'unit.createLogging.instanceIsolation',
        title: 'keeps other logger instances active when one stops',
        condition: 'Two independent loggers emit records before one is stopped.',
        expectedResult:
          'Stopping one logger does not stop or destroy the other logger, which continues recording.',
        patterns: {
          shutdown: {
            label: 'graceful shutdown',
            condition: 'The first logger begins shutdown and waits for its destination to finish.',
          },
          abort: {
            label: 'explicit abort',
            condition: 'The first logger is explicitly aborted.',
          },
          error: {
            label: 'destination error',
            condition: 'The first destination emits an error.',
          },
        },
      },
      configurationFailure: {
        id: 'unit.createLogging.configurationFailure',
        title: 'contains a settings failure within its own logger',
        condition: "One logger's settings getter throws while another logger has healthy settings.",
        expectedResult:
          'The broken logger does not retry or format records; the healthy logger initializes and records normally.',
      },
    },
  },
  logger: {
    testFile: 'test/unit/lib/logger.test.ts',
    cases: {
      selectedFields: {
        id: 'unit.logger.selectedFields',
        title:
          'selects known fields and preserves application error messages at the selected level',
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
        condition:
          'Abort is called twice before the first record, followed by logging and shutdown.',
        expectedResult: 'No destination is ever initialized.',
      },
      shutdownBeforeInitialization: {
        id: 'unit.logger.shutdownBeforeInitialization',
        title: 'never initializes after shutdown',
        condition: 'Shutdown completes before the first record, followed by a log call.',
        expectedResult: 'No destination is ever initialized.',
      },
    },
  },
  getVideoInfo: {
    testFile: 'test/unit/tools/getVideoInfo.test.ts',
    cases: {
      successfulOutput: {
        id: 'unit.getVideoInfo.successfulOutput',
        title: 'returns matching structured and text output with a normalized publication date',
        condition:
          'Normalization, fetching, and parsing succeed with complete video information and a UTC ISO 8601 publication string.',
        expectedResult:
          'Structured and JSON text outputs match; each stage runs once, success is logged once, and the parsed video information remains unchanged.',
      },
      nullPublicationDate: {
        id: 'unit.getVideoInfo.nullPublicationDate',
        title: 'preserves a null publication date',
        condition: 'The parser succeeds with a null publication date.',
        expectedResult:
          'Both MCP output forms retain null and one successful completion is logged.',
      },
      normalizationFailure: {
        id: 'unit.getVideoInfo.normalizationFailure',
        title: 'returns an error without fetching or parsing when normalization fails',
        condition: 'Input normalization returns INPUT_INVALID_VIDEO.',
        expectedResult:
          'The public input error is returned and logged using the original error; fetching and parsing are skipped.',
      },
      fetchFailure: {
        id: 'unit.getVideoInfo.fetchFailure',
        title: 'returns an error without parsing when fetching fails',
        condition: 'Fetching returns YOUTUBE_NETWORK_ERROR after successful normalization.',
        expectedResult:
          'The public network error is returned and logged using the original error; parsing is skipped.',
      },
      parseFailure: {
        id: 'unit.getVideoInfo.parseFailure',
        title: 'returns an error when parsing fails',
        condition: 'Parsing returns YOUTUBE_RESPONSE_INVALID with structured details.',
        expectedResult:
          'The MCP response contains only the fixed public message and code, while the original detailed error is logged.',
      },
      normalizationException: {
        id: 'unit.getVideoInfo.normalizationException',
        title: 'hides unexpected errors thrown during normalization',
        condition: 'Normalization throws an Error containing a private API key.',
        expectedResult:
          'A fixed UNEXPECTED_ERROR response is returned once, the original cause is logged, and fetching and parsing are skipped.',
      },
      fetchRejection: {
        id: 'unit.getVideoInfo.fetchRejection',
        title: 'hides unexpected rejections during fetching',
        condition: 'Fetching rejects with an Error containing a private API key.',
        expectedResult:
          'A fixed UNEXPECTED_ERROR response is returned once, the original cause is logged, and parsing is skipped.',
      },
      parseException: {
        id: 'unit.getVideoInfo.parseException',
        title: 'hides unexpected errors thrown during parsing',
        condition: 'Parsing throws an Error containing private parser details.',
        expectedResult:
          'A fixed UNEXPECTED_ERROR response is returned, the original cause is logged, and no success log is emitted.',
      },
      jsonSerializationFailure: {
        id: 'unit.getVideoInfo.jsonSerializationFailure',
        title: 'reports a failure if output JSON serialization throws',
        condition: 'The parsed thumbnails have a toJSON method that throws.',
        expectedResult:
          'A fixed UNEXPECTED_ERROR response is returned; the logged error retains the original cause, and no success log is emitted.',
      },
      timingAndLifecycle: {
        id: 'unit.getVideoInfo.timingAndLifecycle',
        title: 'logs one start and one completion with the elapsed duration',
        condition: 'A successful call runs with mocked start and end times 25 ms apart.',
        expectedResult:
          'Exactly one start and one successful completion record are emitted, with durationMs 25 and no input or API key fields.',
      },
    },
  },
} as const satisfies CaseCatalog

const unitYoutubeCases = {
  durationSchema: {
    testFile: 'test/unit/youtube/durationSchema.test.ts',
    cases: {
      validDuration: {
        id: 'unit.durationSchema.validDuration',
        title: 'converts supported durations to total seconds',
        condition: 'A supported duration uses non-negative integer units.',
        expectedResult: 'Succeeds and returns the expected total seconds.',
        patterns: {
          hoursMinutesSeconds: {
            label: 'hours, minutes, and seconds',
            condition: 'The duration contains hours, minutes, and seconds.',
            expectedResult: 'Succeeds with 3723 seconds.',
          },
          daysHoursMinutesSeconds: {
            label: 'days, hours, minutes, and seconds',
            condition: 'All four supported units are present.',
            expectedResult: 'Succeeds with 93784 seconds.',
          },
          daysOnly: {
            label: 'days only',
            condition: 'Only the day component is present.',
            expectedResult: 'Succeeds with 86400 seconds.',
          },
          hoursOnly: {
            label: 'hours only',
            condition: 'Only the hour component is present.',
            expectedResult: 'Succeeds with 3600 seconds.',
          },
          minutesOnly: {
            label: 'minutes only',
            condition: 'Only the minute component is present.',
            expectedResult: 'Succeeds with 60 seconds.',
          },
          secondsOnly: {
            label: 'seconds only',
            condition: 'Only the second component is present.',
            expectedResult: 'Succeeds with 1 second.',
          },
          hoursAndSeconds: {
            label: 'hours and seconds',
            condition: 'The duration contains hours and seconds but no minutes.',
            expectedResult: 'Succeeds with 3603 seconds.',
          },
          daysAndSeconds: {
            label: 'days and seconds',
            condition: 'The duration contains days and seconds but no hours or minutes.',
            expectedResult: 'Succeeds with 86403 seconds.',
          },
          minutesAbove59: {
            label: 'minutes above 59',
            condition: 'The minute component is 90.',
            expectedResult: 'Succeeds with 5400 seconds.',
          },
          secondsAbove59: {
            label: 'seconds above 59',
            condition: 'The second component is 90.',
            expectedResult: 'Succeeds with 90 seconds.',
          },
          hoursAbove23: {
            label: 'hours above 23',
            condition: 'The hour component is 25.',
            expectedResult: 'Succeeds with 90000 seconds.',
          },
          zeroSeconds: {
            label: 'zero seconds',
            condition: 'The only component is zero seconds.',
            expectedResult: 'Succeeds with 0 seconds.',
          },
          zeroDays: {
            label: 'zero days',
            condition: 'The only component is zero days.',
            expectedResult: 'Succeeds with 0 seconds.',
          },
          allZeroUnits: {
            label: 'all units are zero',
            condition: 'Days, hours, minutes, and seconds are all zero.',
            expectedResult: 'Succeeds with 0 seconds.',
          },
          leadingZeroSeconds: {
            label: 'leading zeros in seconds',
            condition: 'The second component has leading zeros.',
            expectedResult: 'Succeeds with 1 second.',
          },
          leadingZeroDays: {
            label: 'leading zero in days',
            condition: 'The day component has a leading zero.',
            expectedResult: 'Succeeds with 86400 seconds.',
          },
        },
      },
      absentDuration: {
        id: 'unit.durationSchema.absentDuration',
        title: 'preserves absent durations',
        condition: 'The duration is absent.',
        expectedResult: 'Succeeds and preserves the original nullish value.',
        patterns: {
          undefined: {
            label: 'undefined',
            condition: 'The duration is undefined.',
          },
          null: {
            label: 'null',
            condition: 'The duration is null.',
          },
        },
      },
      maximumSeconds: {
        id: 'unit.durationSchema.maximumSeconds',
        title: 'accepts the maximum safe total seconds',
        condition: 'The duration totals Number.MAX_SAFE_INTEGER seconds.',
        expectedResult: 'Succeeds with Number.MAX_SAFE_INTEGER.',
        patterns: {
          secondsOnly: {
            label: 'seconds only',
            condition: 'The total is expressed entirely in seconds.',
          },
          minutesAndSeconds: {
            label: 'minutes and seconds',
            condition: 'The total is expressed as minutes and seconds.',
          },
        },
      },
      invalidType: {
        id: 'unit.durationSchema.invalidType',
        title: 'rejects non-string durations without coercion',
        condition: 'A non-nullish duration has a non-string type.',
        expectedResult: 'Fails with one root issue: Expected a string or null.',
        patterns: {
          number: {
            label: 'a number',
            condition: 'The supplied duration is a number.',
          },
          boolean: {
            label: 'a boolean',
            condition: 'The supplied duration is a boolean.',
          },
          array: {
            label: 'an array',
            condition: 'The supplied duration is an array.',
          },
          object: {
            label: 'an object',
            condition: 'The supplied duration is an object.',
          },
        },
      },
      invalidFormat: {
        id: 'unit.durationSchema.invalidFormat',
        title: 'rejects malformed durations',
        condition: 'The duration has a malformed ISO 8601 structure.',
        expectedResult:
          'Fails with one root issue describing the supported non-negative integer duration format.',
        patterns: {
          empty: {
            label: 'an empty string',
            condition: 'The duration is an empty string.',
          },
          periodOnly: {
            label: 'only the period prefix',
            condition: 'The duration contains only P.',
          },
          timePrefixOnly: {
            label: 'only the period and time prefixes',
            condition: 'The duration contains only PT.',
          },
          emptyTimeSection: {
            label: 'a day followed by an empty time section',
            condition: 'A day component is followed by T without time components.',
          },
          missingTimeSeparator: {
            label: 'hours without a time separator',
            condition: 'An hour component appears without T.',
          },
          missingSeparatorAfterDays: {
            label: 'days and hours without a time separator',
            condition: 'Day and hour components are joined without T.',
          },
          missingUnit: {
            label: 'a number without a unit',
            condition: 'A number appears without a unit.',
          },
          missingPeriodPrefix: {
            label: 'hours without the period prefix',
            condition: 'An hour component appears without the leading P.',
          },
          reversedUnits: {
            label: 'minutes before hours',
            condition: 'Minutes precede hours.',
          },
          repeatedUnits: {
            label: 'repeated seconds',
            condition: 'The seconds unit appears twice.',
          },
          trailingText: {
            label: 'text after seconds',
            condition: 'Extra text follows the seconds component.',
          },
        },
      },
      unsupportedFormat: {
        id: 'unit.durationSchema.unsupportedFormat',
        title: 'rejects unsupported duration formats',
        condition: 'The duration uses an unsupported unit or numeric notation.',
        expectedResult:
          'Fails with one root issue describing the supported non-negative integer duration format.',
        patterns: {
          years: {
            label: 'years',
            condition: 'The duration uses a year component.',
          },
          months: {
            label: 'months',
            condition: 'The duration uses a month component.',
          },
          weeks: {
            label: 'weeks',
            condition: 'The duration uses a week component.',
          },
          fraction: {
            label: 'fractional seconds',
            condition: 'The seconds value is fractional.',
          },
          exponent: {
            label: 'exponential notation',
            condition: 'The seconds value uses exponential notation.',
          },
          negativeUnit: {
            label: 'a negative unit value',
            condition: 'The seconds value has a negative sign.',
          },
          positiveUnit: {
            label: 'an explicit positive unit sign',
            condition: 'The seconds value has an explicit positive sign.',
          },
          negativeDuration: {
            label: 'a negative duration sign',
            condition: 'A negative sign precedes the duration.',
          },
          positiveDuration: {
            label: 'a positive duration sign',
            condition: 'A positive sign precedes the duration.',
          },
          lowercase: {
            label: 'lowercase prefixes and units',
            condition: 'The prefixes and units are lowercase.',
          },
        },
      },
      whitespace: {
        id: 'unit.durationSchema.whitespace',
        title: 'rejects whitespace in durations',
        condition: 'The duration contains whitespace beyond its supported syntax.',
        expectedResult:
          'Fails with one root issue describing the supported non-negative integer duration format.',
        patterns: {
          leadingSpace: {
            label: 'a leading space',
            condition: 'A space precedes the duration.',
          },
          trailingSpace: {
            label: 'a trailing space',
            condition: 'A space follows the duration.',
          },
          spaceAfterSeparator: {
            label: 'a space after the time separator',
            condition: 'A space follows the time separator.',
          },
          spaceBeforeUnit: {
            label: 'a space before the unit',
            condition: 'A space appears between the number and unit.',
          },
          trailingLineFeed: {
            label: 'a trailing line feed',
            condition: 'A line feed follows the duration.',
          },
          trailingCarriageReturnLineFeed: {
            label: 'a trailing CRLF',
            condition: 'A carriage return and line feed follow the duration.',
          },
          leadingTab: {
            label: 'a leading tab',
            condition: 'A tab precedes the duration.',
          },
        },
      },
      outOfRange: {
        id: 'unit.durationSchema.outOfRange',
        title: 'rejects totals exceeding the safe integer range',
        condition: 'The format is valid but total seconds exceed Number.MAX_SAFE_INTEGER.',
        expectedResult: 'Fails with one root issue: Expected total seconds to be a safe integer.',
        patterns: {
          secondsOverflow: {
            label: 'overflow in seconds',
            condition: 'The seconds component alone exceeds the safe integer limit.',
          },
          minutesOverflow: {
            label: 'overflow in minutes',
            condition: 'Converting the minute component to seconds exceeds the safe integer limit.',
          },
          daysOverflow: {
            label: 'overflow in days',
            condition: 'Converting the day component to seconds exceeds the safe integer limit.',
          },
          combinedOverflow: {
            label: 'overflow from minutes and seconds combined',
            condition: 'The combined minute and second components exceed the safe integer limit.',
          },
        },
      },
      privateErrorDetails: {
        id: 'unit.durationSchema.privateErrorDetails',
        title: 'reports duration failures without copying the input',
        condition: 'An invalid duration may contain private or very large input values.',
        expectedResult:
          'Returns exactly one root issue with the expected explanation and excludes the input from serialized details.',
        patterns: {
          unsupported: {
            label: 'an unsupported duration',
            condition: 'The input contains private text instead of a supported duration.',
            expectedResult: 'Reports the duration-format explanation without copying the input.',
          },
          aboveSafeLimit: {
            label: 'a total just above the safe integer limit',
            condition: 'The seconds total is one above Number.MAX_SAFE_INTEGER.',
            expectedResult: 'Reports the safe-integer explanation without copying the input.',
          },
          infiniteSeconds: {
            label: 'seconds converted to Infinity',
            condition: 'The seconds component has 400 digits and converts to Infinity.',
            expectedResult: 'Reports the safe-integer explanation without copying the input.',
          },
          infiniteDays: {
            label: 'days overflowing during conversion to seconds',
            condition: 'The day component is finite but overflows during conversion to seconds.',
            expectedResult: 'Reports the safe-integer explanation without copying the input.',
          },
          malformedLargeNumber: {
            label: 'an invalid format containing a very large number',
            condition: 'A 400-digit seconds component is followed by invalid trailing text.',
            expectedResult:
              'Reports only the duration-format explanation without copying the input.',
          },
        },
      },
    },
  },
  fetchVideoInfo: {
    testFile: 'test/unit/youtube/fetchVideoInfo.test.ts',
    cases: {
      success: {
        id: 'unit.fetchVideoInfo.success',
        title: 'returns a success result containing the response JSON',
        condition: 'fetch resolves to a successful JSON response and the elapsed time is 12.5 ms.',
        expectedResult:
          'Returns the response JSON, calls fetch once, and logs request start and successful completion with 12.5 ms.',
      },
      requestParameters: {
        id: 'unit.fetchVideoInfo.requestParameters',
        title: 'sends a GET request with the expected endpoint and parameters',
        condition: 'A video ID and API key are supplied.',
        expectedResult:
          'Uses GET on the YouTube videos endpoint with id, key, snippet/contentDetails, and an AbortSignal.',
      },
      httpFailure: {
        id: 'unit.fetchVideoInfo.httpFailure',
        title: 'cancels the response body and returns HTTP failures',
        condition: 'The API responds with a non-success HTTP status.',
        expectedResult:
          'Returns YOUTUBE_HTTP_ERROR (3003) with the status, calls fetch once, cancels the body without parsing it, and excludes private response text and a cause.',
        patterns: {
          badRequest: {
            label: '400 Bad Request',
            condition: 'The response status is 400 Bad Request.',
          },
          forbidden: {
            label: '403 Forbidden',
            condition: 'The response status is 403 Forbidden.',
          },
          notFound: {
            label: '404 Not Found',
            condition: 'The response status is 404 Not Found.',
          },
          tooManyRequests: {
            label: '429 Too Many Requests',
            condition: 'The response status is 429 Too Many Requests.',
          },
          internalServerError: {
            label: '500 Internal Server Error',
            condition: 'The response status is 500 Internal Server Error.',
          },
          serviceUnavailable: {
            label: '503 Service Unavailable',
            condition: 'The response status is 503 Service Unavailable.',
          },
        },
      },
      httpFailureWithoutBody: {
        id: 'unit.fetchVideoInfo.httpFailureWithoutBody',
        title: 'returns an HTTP failure when the response has no body',
        condition: 'The API responds with HTTP 503 and a null body.',
        expectedResult:
          'Returns YOUTUBE_HTTP_ERROR (3003) with status 503, calls fetch once, and does not attach a cause.',
      },
      httpFailureCancellationRejected: {
        id: 'unit.fetchVideoInfo.httpFailureCancellationRejected',
        title: 'preserves the HTTP failure when body cancellation is rejected',
        condition: 'The API responds with HTTP 503 and the response stream rejects cancellation.',
        expectedResult:
          'Attempts cancellation once, preserves YOUTUBE_HTTP_ERROR (3003) and status 503 without a cause or private cleanup text, and logs start and failed completion once each.',
      },
      networkFailure: {
        id: 'unit.fetchVideoInfo.networkFailure',
        title: 'returns a failure result for network errors',
        condition: 'fetch rejects with a TypeError.',
        expectedResult:
          'Returns YOUTUBE_NETWORK_ERROR (3002), preserves the cause, and logs failed completion.',
      },
      invalidJson: {
        id: 'unit.fetchVideoInfo.invalidJson',
        title: 'returns a failure result when the response body is not valid JSON',
        condition: 'The successful response body is not valid JSON.',
        expectedResult: 'Returns YOUTUBE_BODY_ERROR (3004), empty params, and a SyntaxError cause.',
      },
      requestTimeout: {
        id: 'unit.fetchVideoInfo.requestTimeout',
        title: 'sets a 10-second timeout and returns a failure result on cancellation',
        condition: 'The shared request signal is aborted with TimeoutError while fetch is pending.',
        expectedResult:
          'Creates one 10000 ms timeout, passes its signal to fetch, and returns YOUTUBE_TIMEOUT (3001) with the timeout value and original cause.',
      },
      bodyDecodeFailure: {
        id: 'unit.fetchVideoInfo.bodyDecodeFailure',
        title: 'returns a failure result when the response body cannot be decoded',
        condition: 'Response.json rejects with a decoding TypeError.',
        expectedResult: 'Returns YOUTUBE_BODY_ERROR and preserves the original cause.',
      },
      bodyTimeout: {
        id: 'unit.fetchVideoInfo.bodyTimeout',
        title: 'returns a failure result when the timeout occurs while reading the response body',
        condition: 'The request signal times out while Response.json rejects with AbortError.',
        expectedResult:
          'Reuses the one 10000 ms signal and returns YOUTUBE_TIMEOUT with timeoutMs and the body error as its cause.',
      },
      rejectionReason: {
        id: 'unit.fetchVideoInfo.rejectionReason',
        title: 'returns a network failure for rejected fetch promises',
        condition: 'fetch rejects with different kinds of rejection reasons.',
        expectedResult:
          'Returns YOUTUBE_NETWORK_ERROR and preserves the exact rejection reason as its cause.',
        patterns: {
          error: {
            label: 'an Error',
            condition: 'The rejection reason is an Error.',
          },
          string: {
            label: 'a string',
            condition: 'The rejection reason is a string.',
          },
          null: {
            label: 'null',
            condition: 'The rejection reason is null.',
          },
          undefined: {
            label: 'undefined',
            condition: 'The rejection reason is undefined.',
          },
          number: {
            label: 'a number',
            condition: 'The rejection reason is a number.',
          },
          boolean: {
            label: 'a boolean',
            condition: 'The rejection reason is a boolean.',
          },
        },
      },
      privateJsonError: {
        id: 'unit.fetchVideoInfo.privateJsonError',
        title: 'preserves the original JSON error without copying it into the public message',
        condition: 'JSON decoding throws a SyntaxError containing private text.',
        expectedResult:
          'Keeps the original cause, message, and stack unchanged, exposes no private text or params, and retains fetchVideoInfo in the application error stack.',
      },
      unvalidatedJson: {
        id: 'unit.fetchVideoInfo.unvalidatedJson',
        title: 'returns unvalidated JSON unchanged',
        condition: 'The HTTP response succeeds with arbitrary valid JSON.',
        expectedResult:
          'Returns success with the JSON value unchanged without validating video structure.',
        patterns: {
          null: {
            label: 'null',
            condition: 'The response JSON is null.',
          },
          boolean: {
            label: 'a boolean',
            condition: 'The response JSON is a boolean.',
          },
          number: {
            label: 'a number',
            condition: 'The response JSON is a number.',
          },
          string: {
            label: 'a string',
            condition: 'The response JSON is a string.',
          },
          array: {
            label: 'an array',
            condition: 'The response JSON is an array.',
          },
          object: {
            label: 'an unrelated object',
            condition: 'The response JSON is an unrelated object.',
          },
        },
      },
      apiKeyEncoding: {
        id: 'unit.fetchVideoInfo.apiKeyEncoding',
        title: 'encodes API key characters without adding unintended query parameters',
        condition: 'The API key contains query and fragment punctuation.',
        expectedResult:
          'Preserves the complete key, includes exactly id/key/part query keys and snippet/contentDetails, and adds no URL fragment.',
      },
      unabortedTimeout: {
        id: 'unit.fetchVideoInfo.unabortedTimeout',
        title: 'does not classify an un-aborted operation as a timeout',
        condition:
          'An operation rejects with TimeoutError while the actual signal remains un-aborted.',
        expectedResult:
          'Preserves the cause and classifies by the failing operation instead of the exception name.',
        patterns: {
          request: {
            label: 'request rejection',
            condition: 'fetch rejects before a response body is available.',
            expectedResult: 'Returns YOUTUBE_NETWORK_ERROR with the original cause.',
          },
          body: {
            label: 'body rejection',
            condition: 'Reading Response.json rejects after fetch resolves.',
            expectedResult: 'Returns YOUTUBE_BODY_ERROR with the original cause.',
          },
        },
      },
      setupException: {
        id: 'unit.fetchVideoInfo.setupException',
        title: 'returns an unexpected failure if request setup throws before fetch',
        condition: 'Creating the timeout signal throws before fetch is called.',
        expectedResult:
          'Returns UNEXPECTED_ERROR (9001) with empty params and the cause, skips fetch, and logs exactly one start and one failed completion with 7 ms.',
      },
      privateCommunicationLogs: {
        id: 'unit.fetchVideoInfo.privateCommunicationLogs',
        title: 'logs only the outcome and duration without the request or external cause',
        condition: 'fetch rejects with private text while a private API key is used.',
        expectedResult:
          'Logs only start and failed completion with 5.5 ms, excluding the request, API key, and external cause.',
      },
    },
  },
  normalizeVideoId: {
    testFile: 'test/unit/youtube/normalizeVideoId.test.ts',
    cases: {
      directVideoId: {
        id: 'unit.normalizeVideoId.directVideoId',
        title: 'returns the video ID for a valid video ID input',
        condition: 'The input is a valid plain video ID.',
        expectedResult: 'Returns success with the same video ID.',
      },
      allowedPunctuation: {
        id: 'unit.normalizeVideoId.allowedPunctuation',
        title: 'accepts video IDs containing permitted punctuation',
        condition: 'The video ID contains permitted punctuation.',
        expectedResult: 'Returns success with the original video ID unchanged.',
        patterns: {
          hyphen: {
            label: 'a hyphen',
            condition: 'The video ID contains a hyphen.',
          },
          underscore: {
            label: 'an underscore',
            condition: 'The video ID contains an underscore.',
          },
          both: {
            label: 'a hyphen and an underscore',
            condition: 'The video ID contains a hyphen and an underscore.',
          },
        },
      },
      watchHost: {
        id: 'unit.normalizeVideoId.watchHost',
        title: 'extracts video IDs from supported watch hosts',
        condition: 'A watch URL uses a supported hostname.',
        expectedResult: 'Returns the video ID from the v query parameter.',
        patterns: {
          bare: {
            label: 'youtube.com',
            condition: 'The URL uses youtube.com as its host.',
          },
          www: {
            label: 'www.youtube.com',
            condition: 'The URL uses www.youtube.com as its host.',
          },
        },
      },
      shortHost: {
        id: 'unit.normalizeVideoId.shortHost',
        title: 'extracts video IDs from supported shortened hosts',
        condition: 'A shortened URL uses a supported hostname.',
        expectedResult: 'Returns the video ID from the URL path.',
        patterns: {
          bare: {
            label: 'youtu.be',
            condition: 'The URL uses youtu.be as its host.',
          },
          www: {
            label: 'www.youtu.be',
            condition: 'The URL uses www.youtu.be as its host.',
          },
        },
      },
      webProtocol: {
        id: 'unit.normalizeVideoId.webProtocol',
        title: 'accepts supported web protocols',
        condition: 'The YouTube URL uses a supported protocol.',
        expectedResult: 'Returns success with the requested video ID.',
        patterns: {
          http: {
            label: 'HTTP',
            condition: 'The URL uses HTTP.',
          },
          https: {
            label: 'HTTPS',
            condition: 'The URL uses HTTPS.',
          },
        },
      },
      extraQuery: {
        id: 'unit.normalizeVideoId.extraQuery',
        title: 'ignores additional query parameters',
        condition: 'The URL includes an additional playback-time query parameter.',
        expectedResult: 'Returns only the video ID, independently of query order and URL form.',
        patterns: {
          afterVideo: {
            label: 'time after the video query',
            condition: 'The time parameter follows v in a watch URL.',
          },
          beforeVideo: {
            label: 'time before the video query',
            condition: 'The time parameter precedes v in a watch URL.',
          },
          shortUrl: {
            label: 'time on a shortened URL',
            condition: 'A shortened URL contains the time parameter.',
          },
        },
      },
      fragment: {
        id: 'unit.normalizeVideoId.fragment',
        title: 'ignores URL fragments',
        condition: 'A supported URL includes a playback-time fragment.',
        expectedResult: 'Returns the video ID without the fragment.',
        patterns: {
          watch: {
            label: 'watch URL',
            condition: 'A watch URL contains the fragment.',
          },
          short: {
            label: 'shortened URL',
            condition: 'A shortened URL contains the fragment.',
          },
        },
      },
      emptyInput: {
        id: 'unit.normalizeVideoId.emptyInput',
        title: 'returns a failure result for an empty input',
        condition: 'The input is an empty string.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
      },
      invalidUrl: {
        id: 'unit.normalizeVideoId.invalidUrl',
        title: 'rejects invalid URLs',
        condition: 'The input is not a valid supported URL.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
        patterns: {
          malformed: {
            label: 'malformed URL',
            condition: 'The input is arbitrary text rather than a URL.',
          },
          missingProtocol: {
            label: 'URL without a protocol',
            condition: 'The watch URL omits its protocol.',
          },
        },
      },
      unsupportedProtocol: {
        id: 'unit.normalizeVideoId.unsupportedProtocol',
        title: 'rejects non-HTTP(S) URLs',
        condition: 'The URL uses a protocol other than HTTP or HTTPS.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
        patterns: {
          ftp: {
            label: 'FTP',
            condition: 'The shortened URL uses FTP.',
          },
          webSocket: {
            label: 'WebSocket',
            condition: 'The watch URL uses WebSocket.',
          },
        },
      },
      unsupportedHost: {
        id: 'unit.normalizeVideoId.unsupportedHost',
        title: 'rejects non-YouTube hosts',
        condition: 'The URL hostname is not a supported YouTube host.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
        patterns: {
          unrelated: {
            label: 'an unrelated host',
            condition: 'The host is example.com.',
          },
          lookalike: {
            label: 'a lookalike subdomain',
            condition: 'The host is youtube.com.example.com.',
          },
        },
      },
      unsupportedPath: {
        id: 'unit.normalizeVideoId.unsupportedPath',
        title: 'rejects unsupported YouTube URL paths',
        condition: 'The URL uses a path outside the supported watch format.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
        patterns: {
          idAsPath: {
            label: 'an ID directly in the path',
            condition: 'The video ID appears directly after the host.',
          },
          shorts: {
            label: 'a Shorts path',
            condition: 'The URL uses the shorts path.',
          },
          embed: {
            label: 'an embed path',
            condition: 'The URL uses the embed path.',
          },
        },
      },
      missingVideoQuery: {
        id: 'unit.normalizeVideoId.missingVideoQuery',
        title: 'returns a failure result when a watch URL has no "v" parameter',
        condition: 'The watch URL contains a time parameter but no v parameter.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
      },
      emptyVideoId: {
        id: 'unit.normalizeVideoId.emptyVideoId',
        title: 'rejects empty video IDs in URLs',
        condition: 'A supported URL has an empty video ID.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
        patterns: {
          watch: {
            label: 'empty watch query value',
            condition: 'The watch URL has an empty v value.',
          },
          short: {
            label: 'empty shortened path',
            condition: 'The shortened URL has an empty path.',
          },
        },
      },
      invalidLength: {
        id: 'unit.normalizeVideoId.invalidLength',
        title: 'rejects video IDs with invalid lengths',
        condition: 'A plain or URL-embedded video ID has a length other than 11.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
        patterns: {
          directShort: {
            label: 'a 10-character direct ID',
            condition: 'A direct video ID has 10 characters.',
          },
          directLong: {
            label: 'a 12-character direct ID',
            condition: 'A direct video ID has 12 characters.',
          },
          watchShort: {
            label: 'a 10-character watch ID',
            condition: 'The watch URL video ID has 10 characters.',
          },
          watchLong: {
            label: 'a 12-character watch ID',
            condition: 'The watch URL video ID has 12 characters.',
          },
          shortUrlShort: {
            label: 'a 10-character shortened-URL ID',
            condition: 'The shortened URL video ID has 10 characters.',
          },
          shortUrlLong: {
            label: 'a 12-character shortened-URL ID',
            condition: 'The shortened URL video ID has 12 characters.',
          },
        },
      },
      invalidCharacters: {
        id: 'unit.normalizeVideoId.invalidCharacters',
        title: 'rejects video IDs containing invalid characters',
        condition: 'A plain or URL-embedded video ID contains an exclamation mark.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
        patterns: {
          direct: {
            label: 'a direct ID',
            condition: 'The exclamation mark occurs in a direct video ID.',
          },
          watch: {
            label: 'a watch URL',
            condition: 'The exclamation mark occurs in a watch URL video ID.',
          },
          short: {
            label: 'a shortened URL',
            condition: 'The exclamation mark occurs in a shortened URL video ID.',
          },
        },
      },
      extraShortPath: {
        id: 'unit.normalizeVideoId.extraShortPath',
        title: 'returns a failure result for a shortened URL with extra path segments',
        condition: 'The shortened URL has an extra segment after the video ID.',
        expectedResult: 'Returns a failure result with a non-empty error message.',
      },
      errorClassification: {
        id: 'unit.normalizeVideoId.errorClassification',
        title: 'classifies invalid inputs without publishing them',
        condition: 'The input violates an input, protocol, host, URL, or video-ID rule.',
        expectedResult:
          'Returns the expected error name/code at info level, empty params, and a message excluding the input.',
        patterns: {
          invalidInput: {
            label: 'unparseable input',
            condition: 'The input is private text that cannot be parsed as a URL.',
            expectedResult:
              'Returns INPUT_INVALID_VIDEO (2001) at info level without publishing the input.',
          },
          protocol: {
            label: 'FTP protocol',
            condition: 'The URL uses FTP.',
            expectedResult:
              'Returns INPUT_UNSUPPORTED_PROTOCOL (2002) at info level without publishing the input.',
          },
          host: {
            label: 'private non-YouTube host',
            condition: 'The URL uses a private non-YouTube host.',
            expectedResult:
              'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
          },
          hostInUserInfo: {
            label: 'YouTube hostname in user information',
            condition: 'youtube.com appears as user information before a private host.',
            expectedResult:
              'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
          },
          mobileHost: {
            label: 'mobile YouTube hostname',
            condition: 'The URL uses m.youtube.com.',
            expectedResult:
              'Returns INPUT_UNSUPPORTED_HOST (2003) at info level without publishing the input.',
          },
          shortsPath: {
            label: 'a Shorts path',
            condition: 'The URL uses the shorts path.',
            expectedResult:
              'Returns INPUT_UNSUPPORTED_URL (2004) at info level without publishing the input.',
          },
          missingVideoQuery: {
            label: 'a missing v parameter',
            condition: 'The watch URL has no v parameter.',
            expectedResult:
              'Returns INPUT_UNSUPPORTED_URL (2004) at info level without publishing the input.',
          },
          watchTrailingSlash: {
            label: 'a trailing slash on watch',
            condition: 'The watch path ends with a slash.',
            expectedResult:
              'Returns INPUT_UNSUPPORTED_URL (2004) at info level without publishing the input.',
          },
          emptyVideoQuery: {
            label: 'an empty v parameter',
            condition: 'The watch URL has an empty v value.',
            expectedResult:
              'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
          },
          invalidShortId: {
            label: 'an invalid shortened-URL ID',
            condition: 'The shortened URL contains an invalid video ID.',
            expectedResult:
              'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
          },
          shortTrailingSlash: {
            label: 'a trailing slash after a shortened-URL ID',
            condition: 'The shortened URL has a slash after its video ID.',
            expectedResult:
              'Returns INPUT_INVALID_VIDEO_ID (2005) at info level without publishing the input.',
          },
        },
      },
    },
  },
  parseVideoInfo: {
    testFile: 'test/unit/youtube/parseVideoInfo.test.ts',
    cases: {
      completeResponse: {
        id: 'unit.parseVideoInfo.completeResponse',
        title: 'converts a complete response into video information',
        condition: 'The response contains every supported video field.',
        expectedResult:
          'Returns all text, two thumbnails, the normalized URL, a UTC ISO 8601 publication string, and 3723 duration seconds.',
      },
      optionalObjects: {
        id: 'unit.parseVideoInfo.optionalObjects',
        title: 'normalizes absent or empty optional objects',
        condition: 'snippet and contentDetails are absent or empty.',
        expectedResult:
          'Returns minimal video information with the video ID, normalized URL, null optional fields, and no thumbnails.',
        patterns: {
          missing: {
            label: 'missing objects',
            condition: 'Neither snippet nor contentDetails is present.',
          },
          undefined: {
            label: 'undefined objects',
            condition: 'Both properties are explicitly undefined.',
          },
          null: {
            label: 'null objects',
            condition: 'Both properties are null.',
          },
          empty: {
            label: 'empty objects',
            condition: 'Both properties are empty objects.',
          },
        },
      },
      optionalFields: {
        id: 'unit.parseVideoInfo.optionalFields',
        title: 'normalizes nullish optional fields',
        condition: 'All optional snippet fields and the duration are nullish.',
        expectedResult:
          'Returns the same minimal video information with null fields and an empty thumbnail array.',
        patterns: {
          undefined: {
            label: 'undefined',
            condition: 'Each optional field is undefined.',
          },
          null: {
            label: 'null',
            condition: 'Each optional field is null.',
          },
        },
      },
      emptyTextAndZero: {
        id: 'unit.parseVideoInfo.emptyTextAndZero',
        title: 'preserves empty text fields and a zero duration',
        condition: 'The text fields are empty strings and the duration is zero seconds.',
        expectedResult:
          'Keeps the text fields as empty strings and durationSeconds as 0 in a successful result.',
      },
      allowedIdPunctuation: {
        id: 'unit.parseVideoInfo.allowedIdPunctuation',
        title: 'accepts video IDs containing a hyphen and an underscore',
        condition: 'The response ID contains a hyphen and underscore.',
        expectedResult: 'Preserves the ID and creates its corresponding normalized watch URL.',
      },
      invalidResponseStructure: {
        id: 'unit.parseVideoInfo.invalidResponseStructure',
        title: 'rejects invalid response structures',
        condition:
          'The response structure, items collection, video item, or required video ID is invalid.',
        expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
        patterns: {
          undefinedResponse: {
            label: 'undefined response',
            condition: 'The response is undefined.',
          },
          nullResponse: {
            label: 'null response',
            condition: 'The response is null.',
          },
          arrayResponse: {
            label: 'array response',
            condition: 'The response is an array.',
          },
          stringResponse: {
            label: 'string response',
            condition: 'The response is a string.',
          },
          numberResponse: {
            label: 'number response',
            condition: 'The response is a number.',
          },
          booleanResponse: {
            label: 'boolean response',
            condition: 'The response is a boolean.',
          },
          missingItems: {
            label: 'missing items',
            condition: 'The response has no items property.',
          },
          nullItems: {
            label: 'null items',
            condition: 'The items property is null.',
          },
          nonArrayItems: {
            label: 'non-array items',
            condition: 'The items property is an object rather than an array.',
          },
          multipleItems: {
            label: 'multiple items',
            condition: 'The items array contains two videos.',
          },
          nullVideo: {
            label: 'null video item',
            condition: 'The first video item is null.',
          },
          arrayVideo: {
            label: 'array video item',
            condition: 'The first video item is an array.',
          },
          stringVideo: {
            label: 'string video item',
            condition: 'The first video item is a string.',
          },
          missingVideoId: {
            label: 'missing video ID',
            condition: 'The first video item has no id property.',
          },
        },
      },
      invalidVideoId: {
        id: 'unit.parseVideoInfo.invalidVideoId',
        title: 'rejects invalid video IDs',
        condition: 'The video ID has an invalid type, length, or character.',
        expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
        patterns: {
          undefined: {
            label: 'undefined',
            condition: 'The video ID is undefined.',
          },
          null: {
            label: 'null',
            condition: 'The video ID is null.',
          },
          number: {
            label: 'a number',
            condition: 'The video ID is a number.',
          },
          empty: {
            label: 'an empty string',
            condition: 'The video ID is an empty string.',
          },
          short: {
            label: 'a short ID',
            condition: 'The video ID has 10 characters.',
          },
          long: {
            label: 'a long ID',
            condition: 'The video ID has 12 characters.',
          },
          invalidCharacter: {
            label: 'an invalid character',
            condition: 'The video ID contains an exclamation mark.',
          },
        },
      },
      optionalObjectsByField: {
        snippet: {
          invalidObject: {
            id: 'unit.parseVideoInfo.optionalObjectsByField.snippet.invalidObject',
            title: 'rejects invalid optional object types',
            condition:
              'For snippet, an optional object is a non-nullish value with an invalid type.',
            expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
            patterns: {
              array: {
                label: 'an array',
                condition: 'The supplied field value is an array.',
              },
              string: {
                label: 'a string',
                condition: 'The supplied field value is a string.',
              },
              number: {
                label: 'a number',
                condition: 'The supplied field value is a number.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The supplied field value is a boolean.',
              },
            },
          },
        },
        contentDetails: {
          invalidObject: {
            id: 'unit.parseVideoInfo.optionalObjectsByField.contentDetails.invalidObject',
            title: 'rejects invalid optional object types',
            condition:
              'For contentDetails, an optional object is a non-nullish value with an invalid type.',
            expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
            patterns: {
              array: {
                label: 'an array',
                condition: 'The supplied field value is an array.',
              },
              string: {
                label: 'a string',
                condition: 'The supplied field value is a string.',
              },
              number: {
                label: 'a number',
                condition: 'The supplied field value is a number.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The supplied field value is a boolean.',
              },
            },
          },
        },
      },
      snippetFields: {
        title: {
          invalidText: {
            id: 'unit.parseVideoInfo.snippetFields.title.invalidText',
            title: 'rejects non-string snippet fields',
            condition: 'For title, a snippet text field has a non-nullish non-string value.',
            expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
            patterns: {
              number: {
                label: 'a number',
                condition: 'The supplied field value is a number.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The supplied field value is a boolean.',
              },
              array: {
                label: 'an array',
                condition: 'The supplied field value is an array.',
              },
              object: {
                label: 'an object',
                condition: 'The supplied field value is an object.',
              },
            },
          },
        },
        channelId: {
          invalidText: {
            id: 'unit.parseVideoInfo.snippetFields.channelId.invalidText',
            title: 'rejects non-string snippet fields',
            condition: 'For channelId, a snippet text field has a non-nullish non-string value.',
            expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
            patterns: {
              number: {
                label: 'a number',
                condition: 'The supplied field value is a number.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The supplied field value is a boolean.',
              },
              array: {
                label: 'an array',
                condition: 'The supplied field value is an array.',
              },
              object: {
                label: 'an object',
                condition: 'The supplied field value is an object.',
              },
            },
          },
        },
        channelTitle: {
          invalidText: {
            id: 'unit.parseVideoInfo.snippetFields.channelTitle.invalidText',
            title: 'rejects non-string snippet fields',
            condition: 'For channelTitle, a snippet text field has a non-nullish non-string value.',
            expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
            patterns: {
              number: {
                label: 'a number',
                condition: 'The supplied field value is a number.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The supplied field value is a boolean.',
              },
              array: {
                label: 'an array',
                condition: 'The supplied field value is an array.',
              },
              object: {
                label: 'an object',
                condition: 'The supplied field value is an object.',
              },
            },
          },
        },
        description: {
          invalidText: {
            id: 'unit.parseVideoInfo.snippetFields.description.invalidText',
            title: 'rejects non-string snippet fields',
            condition: 'For description, a snippet text field has a non-nullish non-string value.',
            expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
            patterns: {
              number: {
                label: 'a number',
                condition: 'The supplied field value is a number.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The supplied field value is a boolean.',
              },
              array: {
                label: 'an array',
                condition: 'The supplied field value is an array.',
              },
              object: {
                label: 'an object',
                condition: 'The supplied field value is an object.',
              },
            },
          },
        },
        publishedAt: {
          invalidText: {
            id: 'unit.parseVideoInfo.snippetFields.publishedAt.invalidText',
            title: 'rejects non-string snippet fields',
            condition: 'For publishedAt, a snippet text field has a non-nullish non-string value.',
            expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
            patterns: {
              number: {
                label: 'a number',
                condition: 'The supplied field value is a number.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The supplied field value is a boolean.',
              },
              array: {
                label: 'an array',
                condition: 'The supplied field value is an array.',
              },
              object: {
                label: 'an object',
                condition: 'The supplied field value is an object.',
              },
            },
          },
        },
      },
      invalidPublicationDate: {
        id: 'unit.parseVideoInfo.invalidPublicationDate',
        title: 'rejects invalid publication date strings',
        condition: 'publishedAt is a string that cannot be converted to a valid date.',
        expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
        patterns: {
          empty: {
            label: 'an empty string',
            condition: 'publishedAt is an empty string.',
          },
          invalid: {
            label: 'an unparseable date',
            condition: 'publishedAt contains text that Date cannot parse.',
          },
        },
      },
      invalidDurationType: {
        id: 'unit.parseVideoInfo.invalidDurationType',
        title: 'rejects invalid duration types',
        condition: 'The duration has a non-nullish non-string value.',
        expectedResult: 'Returns YOUTUBE_RESPONSE_INVALID (3006) with a non-empty message.',
        patterns: {
          number: {
            label: 'a number',
            condition: 'The duration is a number.',
          },
          boolean: {
            label: 'a boolean',
            condition: 'The duration is a boolean.',
          },
          array: {
            label: 'an array',
            condition: 'The duration is an array.',
          },
          object: {
            label: 'an object',
            condition: 'The duration is an object.',
          },
        },
      },
      invalidDurationFormat: {
        id: 'unit.parseVideoInfo.invalidDurationFormat',
        title: 'reports invalid duration formats',
        condition: 'The duration string does not match the supported format.',
        expectedResult: 'Returns a duration-format issue at $.items.0.contentDetails.duration.',
        patterns: {
          empty: {
            label: 'an empty string',
            condition: 'The duration is an empty string.',
          },
          timePrefixOnly: {
            label: 'only the period and time prefixes',
            condition: 'The duration contains only PT.',
          },
        },
      },
      emptyThumbnailUrl: {
        id: 'unit.parseVideoInfo.emptyThumbnailUrl',
        title: 'reports an empty thumbnail URL as an invalid response',
        condition: 'The first thumbnail candidate contains an empty URL.',
        expectedResult: 'Returns one non-empty-string issue at $.items.0.snippet.thumbnails.0.url.',
      },
      unavailableVideo: {
        id: 'unit.parseVideoInfo.unavailableVideo',
        title: 'distinguishes an unavailable video from an invalid response',
        condition: 'An empty items array is compared with a null items value.',
        expectedResult:
          'The empty array produces VIDEO_UNAVAILABLE (3005) with empty params; null items produces YOUTUBE_RESPONSE_INVALID with an array issue at $.items.',
      },
      privateResponseData: {
        id: 'unit.parseVideoInfo.privateResponseData',
        title: 'reports the invalid field without copying private response data',
        condition: 'The title is an array containing private response text.',
        expectedResult:
          'Returns a string-or-null issue at $.items.0.snippet.title, excludes private text from message and params, and has no own cause.',
      },
      unknownFields: {
        id: 'unit.parseVideoInfo.unknownFields',
        title: 'ignores unknown response fields without mutating the original response',
        condition:
          'Unknown fields appear at response, item, snippet, thumbnail, and contentDetails levels.',
        expectedResult:
          'Returns only supported values, normalizes absent fields, converts the duration to 120 seconds, and leaves the input unchanged.',
      },
      publicationOffset: {
        id: 'unit.parseVideoInfo.publicationOffset',
        title: 'normalizes a publication timestamp with an offset to a UTC ISO 8601 string',
        condition: 'publishedAt contains a +09:00 timezone offset.',
        expectedResult: 'Returns the UTC ISO 8601 publication string 2026-01-02T03:04:05.000Z.',
      },
      publicationDateOnly: {
        id: 'unit.parseVideoInfo.publicationDateOnly',
        title: 'accepts a date-only publication string',
        condition: 'publishedAt contains only the date 2026-01-02.',
        expectedResult: 'Returns the UTC ISO 8601 publication string 2026-01-02T00:00:00.000Z.',
      },
      publicationDateObject: {
        id: 'unit.parseVideoInfo.publicationDateObject',
        title: 'rejects a Date object in the publication field',
        condition: 'publishedAt is a Date object instead of a string.',
        expectedResult:
          'Returns YOUTUBE_RESPONSE_INVALID with a string-or-null issue at $.items.0.snippet.publishedAt.',
      },
      errorPath: {
        id: 'unit.parseVideoInfo.errorPath',
        title: 'reports precise paths for invalid response fields',
        condition: 'The response has a single structural or field validation problem.',
        expectedResult:
          'Returns exactly the expected path and explanation in error.params.details.',
        patterns: {
          response: {
            label: 'the response root',
            condition: 'The entire response is null.',
            expectedResult: 'Returns exactly one issue at $: Expected a response object.',
          },
          itemCount: {
            label: 'the items collection',
            condition: 'The items array contains two valid videos.',
            expectedResult: 'Returns exactly one issue at $.items: Expected at most one video.',
          },
          videoItem: {
            label: 'the first video item',
            condition: 'The first video item is null.',
            expectedResult: 'Returns exactly one issue at $.items.0: Expected a video object.',
          },
          videoId: {
            label: 'the video ID',
            condition: 'The video ID is too short.',
            expectedResult:
              'Returns exactly one issue at $.items.0.id: Expected an 11-character video ID.',
          },
          snippet: {
            label: 'the snippet object',
            condition: 'snippet is an array.',
            expectedResult:
              'Returns exactly one issue at $.items.0.snippet: Expected a snippet object or null.',
          },
          publishedAt: {
            label: 'the publication date',
            condition: 'publishedAt is an invalid date string.',
            expectedResult:
              'Returns exactly one issue at $.items.0.snippet.publishedAt: Expected a valid date string.',
          },
          contentDetails: {
            label: 'the contentDetails object',
            condition: 'contentDetails is an array.',
            expectedResult:
              'Returns exactly one issue at $.items.0.contentDetails: Expected a contentDetails object or null.',
          },
          duration: {
            label: 'the duration field',
            condition: 'duration is a number.',
            expectedResult:
              'Returns exactly one issue at $.items.0.contentDetails.duration: Expected a string or null.',
          },
        },
      },
      snippetErrorPath: {
        id: 'unit.parseVideoInfo.snippetErrorPath',
        title: 'reports precise paths for invalid snippet fields',
        condition: 'A snippet text field contains a non-string value.',
        expectedResult: 'Returns a string-or-null issue at the exact snippet field path.',
        patterns: {
          title: {
            label: 'title',
            condition: 'snippet.title is an array.',
            expectedResult:
              'Returns one issue at $.items.0.snippet.title: Expected a string or null.',
          },
          channelId: {
            label: 'channelId',
            condition: 'snippet.channelId is an array.',
            expectedResult:
              'Returns one issue at $.items.0.snippet.channelId: Expected a string or null.',
          },
          channelTitle: {
            label: 'channelTitle',
            condition: 'snippet.channelTitle is an array.',
            expectedResult:
              'Returns one issue at $.items.0.snippet.channelTitle: Expected a string or null.',
          },
          description: {
            label: 'description',
            condition: 'snippet.description is an array.',
            expectedResult:
              'Returns one issue at $.items.0.snippet.description: Expected a string or null.',
          },
          publishedAt: {
            label: 'publishedAt',
            condition: 'snippet.publishedAt is an array.',
            expectedResult:
              'Returns one issue at $.items.0.snippet.publishedAt: Expected a string or null.',
          },
        },
      },
      durationRange: {
        id: 'unit.parseVideoInfo.durationRange',
        title: 'reports out-of-range durations as invalid responses',
        condition: 'The duration syntax is valid but its total seconds exceed the safe range.',
        expectedResult: 'Returns one safe-integer issue at $.items.0.contentDetails.duration.',
        patterns: {
          aboveSafeLimit: {
            label: 'just above the safe integer limit',
            condition: 'The seconds total is one above Number.MAX_SAFE_INTEGER.',
          },
          infinity: {
            label: 'seconds converted to Infinity',
            condition: 'A 400-digit seconds component converts to Infinity.',
          },
        },
      },
      largeMalformedDuration: {
        id: 'unit.parseVideoInfo.largeMalformedDuration',
        title: 'reports only the format problem for an invalid duration containing a large number',
        condition: 'A very large duration number has invalid trailing syntax.',
        expectedResult:
          'Returns only the duration-format issue at $.items.0.contentDetails.duration.',
      },
      multipleProblems: {
        id: 'unit.parseVideoInfo.multipleProblems',
        title: 'reports problems across the video ID, snippet, thumbnails, and duration',
        condition:
          'The response has simultaneous ID, title, date, thumbnail URL, thumbnail width, and duration problems.',
        expectedResult:
          'Collects all seven expected issues, including two explanations for the width, regardless of issue order.',
      },
      parentAndSibling: {
        id: 'unit.parseVideoInfo.parentAndSibling',
        title:
          'reports an invalid parent and an independent sibling field without inventing child issues',
        condition:
          'snippet has an invalid parent type and contentDetails.duration has an invalid field type.',
        expectedResult:
          'Returns exactly two issues for snippet and duration without adding snippet child issues.',
      },
      itemCountAndData: {
        id: 'unit.parseVideoInfo.itemCountAndData',
        title: 'reports both excessive item count and invalid video data',
        condition: 'The response contains two items and the first item has an invalid ID.',
        expectedResult: 'Reports both the items-count issue and the first video-ID issue.',
      },
      getterExceptions: {
        id: 'unit.parseVideoInfo.getterExceptions',
        title: 'propagates property access errors without replacing them with validation failures',
        condition: 'Reading the top-level items property or a nested duration getter throws.',
        expectedResult: 'Propagates the exact original exception reference for both access points.',
      },
    },
  },
  thumbnailsSchema: {
    testFile: 'test/unit/youtube/thumbnailsSchema.test.ts',
    cases: {
      allCandidates: {
        id: 'unit.thumbnailsSchema.allCandidates',
        title: 'converts all thumbnail candidates into an array',
        condition: 'Two valid thumbnail candidates are supplied.',
        expectedResult:
          'Returns an array containing both candidates with their URL, width, and height unchanged.',
      },
      absentCandidates: {
        id: 'unit.thumbnailsSchema.absentCandidates',
        title: 'returns empty arrays for absent thumbnails',
        condition: 'The thumbnail collection is nullish or empty.',
        expectedResult: 'Succeeds with an empty array.',
        patterns: {
          undefined: {
            label: 'undefined',
            condition: 'The collection is undefined.',
          },
          null: {
            label: 'null',
            condition: 'The collection is null.',
          },
          emptyObject: {
            label: 'an empty object',
            condition: 'The collection is an empty object.',
          },
        },
      },
      missingDimensions: {
        id: 'unit.thumbnailsSchema.missingDimensions',
        title: 'sets both dimensions to null when they are missing',
        condition: 'A thumbnail contains a URL but neither width nor height.',
        expectedResult: 'Preserves the URL and sets both dimensions to null.',
      },
      invalidCollection: {
        id: 'unit.thumbnailsSchema.invalidCollection',
        title: 'rejects invalid thumbnail collection types',
        condition: 'The entire thumbnail collection is not an object.',
        expectedResult: 'Fails with at least one non-empty issue message.',
        patterns: {
          array: {
            label: 'an array',
            condition: 'The collection is an array.',
          },
          string: {
            label: 'a string',
            condition: 'The collection is a string.',
          },
          number: {
            label: 'a number',
            condition: 'The collection is a number.',
          },
          boolean: {
            label: 'a boolean',
            condition: 'The collection is a boolean.',
          },
        },
      },
      invalidCandidate: {
        id: 'unit.thumbnailsSchema.invalidCandidate',
        title: 'rejects invalid thumbnail candidate types',
        condition: 'A candidate is not a non-null object.',
        expectedResult: 'Fails with at least one non-empty issue message.',
        patterns: {
          undefined: {
            label: 'undefined',
            condition: 'The candidate is undefined.',
          },
          null: {
            label: 'null',
            condition: 'The candidate is null.',
          },
          array: {
            label: 'an array',
            condition: 'The candidate is an array.',
          },
          string: {
            label: 'a string',
            condition: 'The candidate is a string.',
          },
          number: {
            label: 'a number',
            condition: 'The candidate is a number.',
          },
          boolean: {
            label: 'a boolean',
            condition: 'The candidate is a boolean.',
          },
        },
      },
      missingUrl: {
        id: 'unit.thumbnailsSchema.missingUrl',
        title: 'returns a failure result when the URL is missing',
        condition: 'A candidate has dimensions but no URL.',
        expectedResult: 'Fails with at least one non-empty issue message.',
      },
      invalidUrl: {
        id: 'unit.thumbnailsSchema.invalidUrl',
        title: 'rejects invalid thumbnail URLs',
        condition: 'A candidate URL is absent, empty, or has a non-string type.',
        expectedResult: 'Fails with at least one non-empty issue message.',
        patterns: {
          undefined: {
            label: 'undefined',
            condition: 'The URL is undefined.',
          },
          null: {
            label: 'null',
            condition: 'The URL is null.',
          },
          empty: {
            label: 'an empty string',
            condition: 'The URL is an empty string.',
          },
          number: {
            label: 'a number',
            condition: 'The URL is a number.',
          },
          boolean: {
            label: 'a boolean',
            condition: 'The URL is a boolean.',
          },
          array: {
            label: 'an array',
            condition: 'The URL is an array.',
          },
          object: {
            label: 'an object',
            condition: 'The URL is an object.',
          },
        },
      },
      dimensionFields: {
        width: {
          missing: {
            id: 'unit.thumbnailsSchema.dimensionFields.width.missing',
            title: 'normalizes a missing value to null',
            condition:
              'For width, one dimension is missing while the URL and other dimension are present.',
            expectedResult:
              'Sets only the missing dimension to null, preserving the URL and other dimension.',
          },
          nullish: {
            id: 'unit.thumbnailsSchema.dimensionFields.width.nullish',
            title: 'normalizes nullish dimensions to null',
            condition:
              'For width, one dimension is nullish while the URL and other dimension are present.',
            expectedResult:
              'Sets the selected dimension to null and preserves the URL and other dimension.',
            patterns: {
              undefined: {
                label: 'undefined',
                condition: 'The width is undefined.',
              },
              null: {
                label: 'null',
                condition: 'The width is null.',
              },
            },
          },
          boundary: {
            id: 'unit.thumbnailsSchema.dimensionFields.width.boundary',
            title: 'preserves valid boundary dimensions',
            condition: 'For width, one dimension is a valid non-negative safe integer boundary.',
            expectedResult: 'Preserves the boundary value, URL, and other dimension.',
            patterns: {
              zero: {
                label: 'zero',
                condition: 'The width is zero.',
              },
              maximum: {
                label: 'Number.MAX_SAFE_INTEGER',
                condition: 'The width is Number.MAX_SAFE_INTEGER.',
              },
            },
          },
          invalid: {
            id: 'unit.thumbnailsSchema.dimensionFields.width.invalid',
            title: 'rejects invalid dimension values',
            condition:
              'For width, one dimension violates the non-negative safe-integer constraint.',
            expectedResult: 'Fails with at least one non-empty issue message.',
            patterns: {
              negative: {
                label: 'a negative number',
                condition: 'The width is a negative number.',
              },
              fraction: {
                label: 'a fractional number',
                condition: 'The width is a fractional number.',
              },
              nan: {
                label: 'NaN',
                condition: 'The width is NaN.',
              },
              positiveInfinity: {
                label: 'positive infinity',
                condition: 'The width is positive infinity.',
              },
              negativeInfinity: {
                label: 'negative infinity',
                condition: 'The width is negative infinity.',
              },
              unsafe: {
                label: 'an unsafe integer',
                condition: 'The width is an unsafe integer.',
              },
              numericString: {
                label: 'a numeric string',
                condition: 'The width is a numeric string.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The width is a boolean.',
              },
              array: {
                label: 'an array',
                condition: 'The width is an array.',
              },
              object: {
                label: 'an object',
                condition: 'The width is an object.',
              },
            },
          },
        },
        height: {
          missing: {
            id: 'unit.thumbnailsSchema.dimensionFields.height.missing',
            title: 'normalizes a missing value to null',
            condition:
              'For height, one dimension is missing while the URL and other dimension are present.',
            expectedResult:
              'Sets only the missing dimension to null, preserving the URL and other dimension.',
          },
          nullish: {
            id: 'unit.thumbnailsSchema.dimensionFields.height.nullish',
            title: 'normalizes nullish dimensions to null',
            condition:
              'For height, one dimension is nullish while the URL and other dimension are present.',
            expectedResult:
              'Sets the selected dimension to null and preserves the URL and other dimension.',
            patterns: {
              undefined: {
                label: 'undefined',
                condition: 'The height is undefined.',
              },
              null: {
                label: 'null',
                condition: 'The height is null.',
              },
            },
          },
          boundary: {
            id: 'unit.thumbnailsSchema.dimensionFields.height.boundary',
            title: 'preserves valid boundary dimensions',
            condition: 'For height, one dimension is a valid non-negative safe integer boundary.',
            expectedResult: 'Preserves the boundary value, URL, and other dimension.',
            patterns: {
              zero: {
                label: 'zero',
                condition: 'The height is zero.',
              },
              maximum: {
                label: 'Number.MAX_SAFE_INTEGER',
                condition: 'The height is Number.MAX_SAFE_INTEGER.',
              },
            },
          },
          invalid: {
            id: 'unit.thumbnailsSchema.dimensionFields.height.invalid',
            title: 'rejects invalid dimension values',
            condition:
              'For height, one dimension violates the non-negative safe-integer constraint.',
            expectedResult: 'Fails with at least one non-empty issue message.',
            patterns: {
              negative: {
                label: 'a negative number',
                condition: 'The height is a negative number.',
              },
              fraction: {
                label: 'a fractional number',
                condition: 'The height is a fractional number.',
              },
              nan: {
                label: 'NaN',
                condition: 'The height is NaN.',
              },
              positiveInfinity: {
                label: 'positive infinity',
                condition: 'The height is positive infinity.',
              },
              negativeInfinity: {
                label: 'negative infinity',
                condition: 'The height is negative infinity.',
              },
              unsafe: {
                label: 'an unsafe integer',
                condition: 'The height is an unsafe integer.',
              },
              numericString: {
                label: 'a numeric string',
                condition: 'The height is a numeric string.',
              },
              boolean: {
                label: 'a boolean',
                condition: 'The height is a boolean.',
              },
              array: {
                label: 'an array',
                condition: 'The height is an array.',
              },
              object: {
                label: 'an object',
                condition: 'The height is an object.',
              },
            },
          },
        },
      },
      invalidFollowingCandidate: {
        id: 'unit.thumbnailsSchema.invalidFollowingCandidate',
        title: 'returns a failure result when an invalid candidate follows a valid candidate',
        condition: 'A valid candidate is followed by one with an empty URL.',
        expectedResult: 'Rejects the whole collection with at least one non-empty issue message.',
      },
      errorDetails: {
        id: 'unit.thumbnailsSchema.errorDetails',
        title: 'reports explanations and locations for thumbnail failures',
        condition: 'The collection, candidate, URL, or dimension contains one validation problem.',
        expectedResult:
          'Returns exactly one issue with the expected relative path and explanation.',
        patterns: {
          collection: {
            label: 'the entire input',
            condition: 'The entire thumbnail input is an array.',
            expectedResult: 'Returns exactly one issue at []: Expected an object.',
          },
          candidate: {
            label: 'a candidate',
            condition: 'The first candidate is null.',
            expectedResult: 'Returns exactly one issue at [0]: Expected a thumbnail object.',
          },
          missingUrl: {
            label: 'a missing URL',
            condition: 'The first candidate has no URL.',
            expectedResult: 'Returns exactly one issue at [0, url]: Expected a string.',
          },
          emptyUrl: {
            label: 'an empty URL',
            condition: 'The first candidate URL is empty.',
            expectedResult: 'Returns exactly one issue at [0, url]: Expected a non-empty string.',
          },
          numericWidth: {
            label: 'a numeric string as width',
            condition: 'The first candidate width is a numeric string.',
            expectedResult: 'Returns exactly one issue at [0, width]: Expected a finite number.',
          },
          fractionalWidth: {
            label: 'a fractional width',
            condition: 'The first candidate width is fractional.',
            expectedResult: 'Returns exactly one issue at [0, width]: Expected an integer.',
          },
          unsafeWidth: {
            label: 'an unsafe integer as width',
            condition: 'The first candidate width exceeds Number.MAX_SAFE_INTEGER.',
            expectedResult:
              'Returns exactly one issue at [0, width]: Expected a value within the safe integer range.',
          },
          negativeWidth: {
            label: 'a negative width',
            condition: 'The first candidate width is negative.',
            expectedResult:
              'Returns exactly one issue at [0, width]: Expected a non-negative value.',
          },
          negativeHeight: {
            label: 'a negative height',
            condition: 'The first candidate height is negative.',
            expectedResult:
              'Returns exactly one issue at [0, height]: Expected a non-negative value.',
          },
        },
      },
      privateCandidateData: {
        id: 'unit.thumbnailsSchema.privateCandidateData',
        title: 'reports an indexed field path without copying an external candidate name or value',
        condition: 'A private candidate name contains a private invalid width value.',
        expectedResult:
          'Reports Expected a finite number at [0, width] and excludes private names and values from serialized details.',
      },
      multipleInvalidFields: {
        id: 'unit.thumbnailsSchema.multipleInvalidFields',
        title: 'reports all invalid fields across multiple candidates',
        condition: 'The first candidate has negative dimensions and a second has an empty URL.',
        expectedResult:
          'Retains exactly three expected issues with indexed field paths, independently of issue order.',
      },
      sameFieldIssues: {
        id: 'unit.thumbnailsSchema.sameFieldIssues',
        title: 'preserves multiple explanations for the same field',
        condition: 'A width is both fractional and negative.',
        expectedResult:
          'Retains both integer and non-negative explanations for [0, width], with exactly two issues.',
      },
      urlSyntaxBoundary: {
        id: 'unit.thumbnailsSchema.urlSyntaxBoundary',
        title: 'preserves non-empty URL strings without syntax validation',
        condition: 'The URL string is non-empty but does not need to be an HTTP URL.',
        expectedResult: 'Preserves the exact string and normalizes missing dimensions to null.',
        patterns: {
          relative: {
            label: 'a relative path',
            condition: 'The URL string is a relative image path.',
          },
          plainText: {
            label: 'plain text',
            condition: 'The URL string is plain text.',
          },
          ftp: {
            label: 'an FTP URL',
            condition: 'The URL string uses FTP.',
          },
          whitespace: {
            label: 'whitespace only',
            condition: 'The URL string consists entirely of spaces.',
          },
        },
      },
      unknownFieldsAndOrder: {
        id: 'unit.thumbnailsSchema.unknownFieldsAndOrder',
        title:
          'ignores unknown entry fields and preserves candidate order without mutating the input',
        condition: 'Candidates use an unknown size name, extra fields, and a missing dimension.',
        expectedResult:
          'Keeps candidate order and required values, normalizes the missing width, omits extra fields, and leaves the input unchanged.',
      },
      protoCandidate: {
        id: 'unit.thumbnailsSchema.protoCandidate',
        title: 'preserves a thumbnail candidate named __proto__ in a JSON object',
        condition: 'A JSON object has its own enumerable __proto__ candidate.',
        expectedResult: 'Preserves the candidate URL and fills both missing dimensions with null.',
      },
      invalidProtoCandidate: {
        id: 'unit.thumbnailsSchema.invalidProtoCandidate',
        title: 'rejects an invalid candidate named __proto__ in a JSON object',
        condition: 'An own enumerable __proto__ candidate has an empty URL.',
        expectedResult: 'Returns the non-empty-string issue at [0, url].',
      },
      getterExceptions: {
        id: 'unit.thumbnailsSchema.getterExceptions',
        title: 'propagates the original exception from candidate and field getters',
        condition: 'A candidate getter or nested width getter throws.',
        expectedResult: 'Propagates the exact original exception reference for both access points.',
      },
    },
  },
} as const satisfies CaseCatalog

const caseCatalogCases = {
  caseCatalog: {
    testFile: 'test/unit/cases/catalog.test.ts',
    cases: {
      joinsByKey: {
        id: 'unit.caseCatalog.joinsByKey',
        title: 'joins patterns by name while preserving data references and descriptions',
        condition:
          'Runtime data is supplied in a different order and one pattern overrides the shared expectation.',
        expectedResult:
          'Rows follow catalog order, retain their original data, and contain the correct IDs, conditions, and expectations without mutation.',
      },
      preservesUndefined: {
        id: 'unit.caseCatalog.preservesUndefined',
        title: 'keeps an explicitly undefined value as valid case data',
        condition: 'A declared pattern has an own data property whose value is undefined.',
        expectedResult:
          'The pattern produces a row whose data remains undefined instead of being treated as missing.',
      },
      rejectsMissingKeys: {
        id: 'unit.caseCatalog.rejectsMissingKeys',
        title: 'rejects missing runtime data keys',
        condition: 'A declared pattern has no corresponding runtime data property.',
        expectedResult:
          'Type checking rejects the call and runtime validation reports the missing key before any row is returned.',
      },
      rejectsExtraKeys: {
        id: 'unit.caseCatalog.rejectsExtraKeys',
        title: 'rejects undeclared runtime data keys',
        condition: 'Runtime data contains a key that is not declared as a pattern.',
        expectedResult:
          'Type checking rejects the call and runtime validation reports the extra key rather than silently ignoring it.',
      },
      rejectsInheritedKeys: {
        id: 'unit.caseCatalog.rejectsInheritedKeys',
        title: 'does not use inherited properties to fill missing case data',
        condition: 'The required runtime data key exists only on the prototype.',
        expectedResult:
          'The key is reported as missing because each pattern requires an own data property.',
      },
      listsNestedCases: {
        id: 'unit.caseCatalog.listsNestedCases',
        title: 'lists nested cases and expands each pattern with its source file',
        condition:
          'A catalog contains a standalone case and a nested group with two named patterns.',
        expectedResult:
          'Three descriptions are returned in definition order with distinct IDs, the source file, and no runtime data.',
      },
      fullParameterizedTitle: {
        id: 'unit.caseCatalog.fullParameterizedTitle',
        title: 'preserves the full identifier and description in parameterized test names',
        condition: 'A parameterized test uses a name longer than the default interpolation limit.',
        expectedResult:
          'The registered Vitest name ends with the complete catalog name, including its full identifier.',
        patterns: {
          longNamedPattern: {
            label: 'a long catalog identifier and description',
            condition: 'The identifier alone exceeds forty characters.',
          },
        },
      },
      validatesCatalog: {
        id: 'unit.caseCatalog.validatesCatalog',
        title: 'keeps catalog identifiers unique and descriptions complete',
        condition:
          'All unit, integration, and E2E descriptions are enumerated without importing test modules.',
        expectedResult:
          'Every ID is unique and belongs to its category; each English description is nonempty and points to an existing test file.',
      },
    },
  },
} as const satisfies CaseCatalog

const caseExportCases = {
  caseExport: {
    testFile: 'test/unit/cases/export.test.ts',
    cases: {
      columnsAndOrder: {
        id: 'unit.caseExport.columnsAndOrder',
        title: 'exports all columns in the supplied row order',
        condition: 'Two complete case descriptions are supplied in descending identifier order.',
        expectedResult:
          'Both tables contain the five named columns and preserve every value and the supplied row order.',
      },
      markdownEscaping: {
        id: 'unit.caseExport.markdownEscaping',
        title: 'preserves Markdown syntax as literal text and normalizes line breaks',
        condition:
          'A description contains HTML and Markdown syntax, existing character references, and CRLF, CR, and LF line breaks.',
        expectedResult:
          'Syntax characters become numeric references, original references remain literal, and each line break becomes a br element within one table cell.',
      },
      csvQuoting: {
        id: 'unit.caseExport.csvQuoting',
        title:
          'quotes CSV cells while preserving punctuation, line breaks, empty values, and Unicode',
        condition:
          'A description contains an empty identifier, commas, quotation marks, mixed line breaks, Japanese text, and an emoji.',
        expectedResult:
          'Every cell is quoted, embedded quotes are doubled, cell contents are unchanged, records end with CRLF, and no BOM is added.',
      },
      emptyList: {
        id: 'unit.caseExport.emptyList',
        title: 'exports table headers for an empty list',
        condition: 'No case descriptions are supplied.',
        expectedResult:
          'Markdown contains its header and separator, CSV contains its header, and neither table has data rows.',
      },
      immutableInput: {
        id: 'unit.caseExport.immutableInput',
        title: 'renders frozen descriptions without mutation or nondeterministic output',
        condition: 'The description objects and their containing array are frozen before export.',
        expectedResult:
          'Export succeeds without changing the input, and repeated calls return the same two tables.',
      },
      catalogRoundTrip: {
        id: 'unit.caseExport.catalogRoundTrip',
        title: 'preserves every catalog row and column in both export formats',
        condition: 'All unit, integration, and E2E descriptions are expanded and rendered.',
        expectedResult:
          'Reading each table reproduces every identifier, name, condition, expected result, and test file in definition order; only Markdown line breaks are normalized.',
      },
    },
  },
} as const satisfies CaseCatalog

const caseCheckCases = {
  caseCheck: {
    testFile: 'test/unit/cases/check.test.ts',
    cases: {
      matchesIdentifiers: {
        id: 'unit.caseCheck.matchesIdentifiers',
        title: 'matches identifiers and files regardless of order or description text',
        condition:
          'Definitions and registrations have matching identifiers and files, but their order and descriptions differ.',
        expectedResult:
          'Returns no problems without comparing description text or array positions.',
      },
      missingPattern: {
        id: 'unit.caseCheck.missingPattern',
        title: 'reports an individual pattern that has no registered test',
        condition: 'Two patterns are defined, but only one has a registered test.',
        expectedResult: 'Reports the missing pattern identifier and its expected test file.',
      },
      unknownIdentifier: {
        id: 'unit.caseCheck.unknownIdentifier',
        title: 'reports a registered identifier that has no definition',
        condition:
          'A matching registration is accompanied by a registration with an unknown identifier.',
        expectedResult: 'Reports the unknown identifier and its registered test file.',
      },
      duplicateDefinitions: {
        id: 'unit.caseCheck.duplicateDefinitions',
        title: 'reports duplicate definition identifiers before they can be overwritten',
        condition: 'Two definitions share the same identifier and one matching test is registered.',
        expectedResult: 'Reports the duplicate definition identifier.',
      },
      duplicateRegistrations: {
        id: 'unit.caseCheck.duplicateRegistrations',
        title: 'reports duplicate registered identifiers',
        condition: 'Two registered tests share an identifier that is defined once.',
        expectedResult: 'Reports the duplicate identifier and both registered files.',
        patterns: {
          sameFile: {
            label: 'within one file',
            condition: 'Both registrations belong to the expected file.',
          },
          differentFile: {
            label: 'across different files',
            condition: 'The second registration belongs to a different file.',
            expectedResult: 'Reports both the duplicate identifier and the unexpected file.',
          },
        },
      },
      wrongFile: {
        id: 'unit.caseCheck.wrongFile',
        title: 'reports an identifier registered in an unexpected file',
        condition: 'A defined identifier is registered once, but in a different test file.',
        expectedResult:
          'Reports the expected and actual files without treating the identifier as missing.',
      },
      invalidIdentifierPrefix: {
        id: 'unit.caseCheck.invalidIdentifierPrefix',
        title: 'reports test names without a valid leading identifier',
        condition: 'A registration name does not follow the required identifier prefix format.',
        expectedResult:
          'Reports the invalid registration name and the definition whose identifier remains unregistered.',
        patterns: {
          absent: {
            label: 'no identifier',
            condition: 'The name contains no bracketed identifier.',
          },
          embedded: {
            label: 'an identifier inside the description',
            condition: 'A bracketed identifier appears after description text.',
          },
          empty: {
            label: 'an empty identifier',
            condition: 'The leading brackets contain no identifier.',
          },
          whitespace: {
            label: 'an identifier containing whitespace',
            condition: 'The leading identifier contains a space.',
          },
          missingSeparator: {
            label: 'no separator after the identifier',
            condition: 'The description immediately follows the closing bracket without a space.',
          },
        },
      },
      collectsProblems: {
        id: 'unit.caseCheck.collectsProblems',
        title: 'reports independent registration problems together',
        condition:
          'Registrations contain an unknown identifier, a wrong file, and a name without an identifier, while another definition is missing.',
        expectedResult: 'Returns all four problems instead of stopping at the first mismatch.',
      },
      immutableInput: {
        id: 'unit.caseCheck.immutableInput',
        title: 'checks frozen inputs without mutation or retained state',
        condition:
          'Definitions, registrations, and their arrays are frozen, and the same mismatch is checked twice.',
        expectedResult: 'Inputs remain unchanged and both calls return the same file mismatch.',
      },
      emptyLists: {
        id: 'unit.caseCheck.emptyLists',
        title: 'returns no comparison problems for two empty lists',
        condition: 'Neither definitions nor registrations are supplied.',
        expectedResult:
          'Returns an empty problem list; rejecting zero collected tests is the CLI responsibility.',
      },
    },
  },
} as const satisfies CaseCatalog

const unitCancellationCases = {
  fetchVideoInfoCancellation: {
    testFile: 'test/unit/youtube/fetchVideoInfoCancellation.test.ts',
    cases: {
      preCancelled: {
        id: 'unit.fetchVideoInfoCancellation.preCancelled',
        title: 'rejects before sending an already cancelled request',
        condition: 'The request signal is already aborted before fetching starts.',
        expectedResult:
          'Rejects with the request reason, skips fetch, and logs one cancelled completion.',
      },
      duringIo: {
        id: 'unit.fetchVideoInfoCancellation.duringIo',
        title: 'stops pending I/O when the request is cancelled',
        condition: 'The request is cancelled while I/O is pending.',
        expectedResult:
          'Aborts the fetch signal, rejects with the request reason, and logs cancellation without the reason.',
        patterns: {
          request: {
            label: 'waiting for response headers',
            condition: 'Fetch is pending and the cancellation reason is a string.',
          },
          body: {
            label: 'reading the response body',
            condition: 'JSON reading is pending and the request reason is named TimeoutError.',
          },
        },
      },
      timeoutWithRequestSignal: {
        id: 'unit.fetchVideoInfoCancellation.timeoutWithRequestSignal',
        title: 'preserves timeout classification with an active request signal',
        condition: 'The timeout signal aborts while the request signal remains active.',
        expectedResult:
          'Returns YOUTUBE_TIMEOUT with timeoutMs 10000 and logs a failed completion.',
        patterns: {
          request: {
            label: 'waiting for response headers',
            condition: 'Fetch is pending.',
          },
          body: {
            label: 'reading the response body',
            condition: 'JSON reading is pending.',
          },
        },
      },
      cancellationRace: {
        id: 'unit.fetchVideoInfoCancellation.cancellationRace',
        title: 'prioritizes request cancellation before completion',
        condition: 'Both signals abort before the pending rejection is processed.',
        expectedResult:
          'Rejects with the request reason and logs cancellation in either abort order.',
        patterns: {
          timeoutFirst: {
            label: 'timeout first',
            condition: 'The timeout signal aborts first.',
          },
          cancellationFirst: {
            label: 'request cancellation first',
            condition: 'The request signal aborts first.',
          },
        },
      },
      duringHttpCleanup: {
        id: 'unit.fetchVideoInfoCancellation.duringHttpCleanup',
        title: 'honors request cancellation during HTTP body cleanup',
        condition: 'An HTTP 503 body cleanup aborts the request and then rejects.',
        expectedResult:
          'Attempts cleanup once and rejects with the request reason without logging a failure.',
      },
      timeoutDuringHttpCleanup: {
        id: 'unit.fetchVideoInfoCancellation.timeoutDuringHttpCleanup',
        title: 'preserves the HTTP failure when only cleanup times out',
        condition: 'An HTTP 503 body cleanup aborts only the timeout signal and then rejects.',
        expectedResult:
          'Preserves YOUTUBE_HTTP_ERROR with status 503 and excludes the cleanup cause.',
      },
      abortErrorWithoutCancellation: {
        id: 'unit.fetchVideoInfoCancellation.abortErrorWithoutCancellation',
        title: 'does not infer request cancellation from an error name',
        condition: 'Fetch rejects with AbortError while both signals remain active.',
        expectedResult: 'Returns YOUTUBE_NETWORK_ERROR and retains the original cause.',
      },
    },
  },
  getVideoInfoCancellation: {
    testFile: 'test/unit/tools/getVideoInfoCancellation.test.ts',
    cases: {
      preCancelled: {
        id: 'unit.getVideoInfoCancellation.preCancelled',
        title: 'skips all processing for an already cancelled request',
        condition: 'The request signal is aborted before the tool starts.',
        expectedResult:
          'Skips normalization, fetching, and parsing; rejects and logs one cancelled completion.',
      },
      pendingFetch: {
        id: 'unit.getVideoInfoCancellation.pendingFetch',
        title: 'propagates cancellation without creating an unexpected error',
        condition: 'The request is cancelled while the fetch operation is pending.',
        expectedResult:
          'Passes the same signal to fetching, skips parsing, and logs cancellation without the reason.',
      },
      completedFetch: {
        id: 'unit.getVideoInfoCancellation.completedFetch',
        title: 'discards fetched data when cancellation is observed before parsing',
        condition: 'Fetching provides data, but the request is aborted before the tool resumes.',
        expectedResult:
          'Rejects with the request reason, skips parsing, and logs cancellation instead of success.',
      },
    },
  },
} as const satisfies CaseCatalog

/** 単体テストの説明定義．テストと一覧作成が同じ定義を参照する． */
export const unitCases = {
  ...unitLibCases,
  ...unitYoutubeCases,
  ...unitCancellationCases,
  ...caseCatalogCases,
  ...caseExportCases,
  ...caseCheckCases,
} as const satisfies CaseCatalog
