import type { CaseSuite } from '#test/cases/types'

/** 対応するテストファイルの説明定義．固定 ID と patterns のキーは変更しない． */
export const appErrorSuite = {
  testFile: 'test/unit/errors/appError.test.ts',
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
    structuredDetails: {
      id: 'unit.errors.structuredDetails',
      title: 'retains structured validation details separately from the fixed public message',
      condition: 'A response validation error receives structured detail paths and messages.',
      expectedResult:
        'The public message stays fixed and the original params and details references are preserved.',
    },
    optionalDetails: {
      id: 'unit.errors.optionalDetails',
      title: 'accepts a response validation error without optional diagnostic details',
      condition: 'YOUTUBE_RESPONSE_INVALID is constructed without options.',
      expectedResult:
        'The classification and fixed message are retained, params is empty, and cause is absent.',
    },
    httpConfigurationFields: {
      id: 'unit.errors.httpConfigurationFields',
      title: 'retains each HTTP configuration field with a fixed public error',
      condition:
        'CONFIG_INVALID_HTTP_CONFIG is constructed with only a fieldName parameter and no cause.',
      expectedResult:
        'The error exposes code 1002, level error, the fixed message, only the supplied fieldName parameter, and no own cause.',
      patterns: {
        port: {
          label: 'HTTP_PORT',
          condition: 'The fieldName is HTTP_PORT.',
        },
        hosts: {
          label: 'HTTP_ALLOWED_HOSTS',
          condition: 'The fieldName is HTTP_ALLOWED_HOSTS.',
        },
        origins: {
          label: 'HTTP_ALLOWED_ORIGINS',
          condition: 'The fieldName is HTTP_ALLOWED_ORIGINS.',
        },
      },
    },
    httpServerCause: {
      id: 'unit.errors.httpServerCause',
      title: 'retains the HTTP server cause separately from the fixed public error',
      condition: 'HTTP_SERVER_ERROR wraps an Error containing a private HTTP listener address.',
      expectedResult:
        'The error exposes code 9003, level error, the fixed message and empty params, while preserving the original cause and stack.',
    },
    classification: {
      id: 'unit.errors.classification',
      title: 'exposes the configured error code and level',
      condition:
        'An application error is constructed with valid arguments for a configured classification.',
      expectedResult:
        'The name, public code, and recommended level match the independent expected mapping.',
      patterns: {
        missingApiKey: {
          label: 'CONFIG_MISSING_API_KEY',
          condition: 'The name is CONFIG_MISSING_API_KEY.',
          expectedResult: 'The code is 1001 and level is error.',
        },
        invalidHttpConfig: {
          label: 'CONFIG_INVALID_HTTP_CONFIG',
          condition: 'The name is CONFIG_INVALID_HTTP_CONFIG.',
          expectedResult: 'The code is 1002 and level is error.',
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
        httpServerError: {
          label: 'HTTP_SERVER_ERROR',
          condition: 'The name is HTTP_SERVER_ERROR.',
          expectedResult: 'The code is 9003 and level is error.',
        },
      },
    },
    transcriptClassification: {
      id: 'unit.errors.transcriptClassification',
      title: 'reports the public transcript error with its code, level, and message',
      condition: 'An application error is constructed for a known transcript failure.',
      expectedResult:
        'The error exposes the expected name, code, level, and complete public message with any supplied parameters substituted.',
      patterns: {
        invalidCursor: {
          label: 'invalid cursor',
          condition: 'The supplied cursor is invalid.',
          expectedResult:
            'The error has code 2006, level info, and the public message for this condition.',
        },
        preparation: {
          label: 'preparation failure',
          condition: 'The server cannot prepare yt-dlp.',
          expectedResult:
            'The error has code 3101, level error, and the public message for this condition.',
        },
        listFailure: {
          label: 'list retrieval failure',
          condition: 'The subtitle list cannot be retrieved.',
          expectedResult:
            'The error has code 3102, level warn, and the public message for this condition.',
        },
        invalidList: {
          label: 'invalid list data',
          condition: 'The retrieved list is invalid for the video.',
          expectedResult:
            'The error has code 3103, level error, and the public message for this condition.',
        },
        unknownLiveStatus: {
          label: 'unknown live status',
          condition: 'The live status of the video cannot be determined.',
          expectedResult:
            'The error has code 3104, level warn, and the public message for this condition.',
        },
        live: {
          label: 'live stream',
          condition: 'The stream is currently live.',
          expectedResult:
            'The error has code 3105, level info, and the public message for this condition.',
        },
        upcoming: {
          label: 'upcoming stream',
          condition: 'The stream has not started.',
          expectedResult:
            'The error has code 3105, level info, and the public message for this condition.',
        },
        archiveProcessing: {
          label: 'recording in progress',
          condition: 'The stream has ended and the recording is still being processed.',
          expectedResult:
            'The error has code 3106, level info, and the public message for this condition.',
        },
        missingManualList: {
          label: 'missing manual list',
          condition: 'The response contains no manual subtitle list.',
          expectedResult:
            'The error has code 3107, level warn, and the public message for this condition.',
        },
        missingAutomaticList: {
          label: 'missing automatic list',
          condition: 'The response contains no automatic subtitle list.',
          expectedResult:
            'The error has code 3107, level warn, and the public message for this condition.',
        },
        unresolvedManual: {
          label: 'unresolved manual subtitles',
          condition: 'Eligibility cannot be determined for the manual list.',
          expectedResult:
            'The error has code 3108, level warn, and the public message for this condition.',
        },
        unresolvedAutomatic: {
          label: 'unresolved automatic subtitles',
          condition: 'Eligibility cannot be determined for the automatic list.',
          expectedResult:
            'The error has code 3108, level warn, and the public message for this condition.',
        },
        noSubtitles: {
          label: 'no eligible subtitles',
          condition: 'Both lists have been checked and contain no eligible subtitles.',
          expectedResult:
            'The error has code 3109, level info, and the public message for this condition.',
        },
        noWebVtt: {
          label: 'no WebVTT format',
          condition: 'The selected subtitle has no downloadable WebVTT format.',
          expectedResult:
            'The error has code 3110, level warn, and the public message for this condition.',
        },
        download: {
          label: 'download failure',
          condition: 'Retrieving the selected subtitle failed.',
          expectedResult:
            'The error has code 3111, level warn, and the public message for this condition.',
        },
        listOutput: {
          label: 'list output exceeds limit',
          condition:
            'Standard output for the list command exceeds its configured limit of 8192 bytes.',
          expectedResult:
            'The error has code 3112, level warn, and the public message for this condition.',
        },
        downloadDiagnostics: {
          label: 'download diagnostics exceed limit',
          condition:
            'Standard error for the download command exceeds its configured limit of 4096 bytes.',
          expectedResult:
            'The error has code 3112, level warn, and the public message for this condition.',
        },
        webVttSize: {
          label: 'WebVTT input too large',
          condition: 'Reading the WebVTT file exceeds the configured limit of 6000 bytes.',
          expectedResult:
            'The error has code 3113, level warn, and the public message for this condition.',
        },
        invalidWebVtt: {
          label: 'invalid WebVTT',
          condition: 'The WebVTT document cannot be parsed.',
          expectedResult:
            'The error has code 3114, level warn, and the public message for this condition.',
        },
        pageSize: {
          label: 'page too large',
          condition:
            'No transcript page fits within the configured response limit of 2000 characters.',
          expectedResult:
            'The error has code 3115, level warn, and the public message for this condition.',
        },
        storeSize: {
          label: 'transcript too large to store',
          condition: 'The entire transcript exceeds the configured storage limit of 9000 bytes.',
          expectedResult:
            'The error has code 3116, level warn, and the public message for this condition.',
        },
        missingResult: {
          label: 'saved result unavailable',
          condition: 'A valid cursor refers to a transcript that the store can no longer provide.',
          expectedResult:
            'The error has code 3117, level info, and the public message for this condition.',
        },
        timeout: {
          label: 'request timeout',
          condition: 'The entire transcript request exceeded its configured deadline of 4500 ms.',
          expectedResult:
            'The error has code 3118, level warn, and the public message for this condition.',
        },
      },
    },
    uniqueCodes: {
      id: 'unit.errors.uniqueCodes',
      title: 'assigns a distinct public code to every error classification',
      condition: 'The error catalog includes all existing and transcript classifications.',
      expectedResult:
        'The number of distinct codes equals the number of configured classifications.',
    },
  },
} as const satisfies CaseSuite
