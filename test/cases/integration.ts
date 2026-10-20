import type { CaseCatalog } from './types.ts'

// 結合テストの説明を集約する．入力値・期待値・mock・検証処理は各テストファイルへ置く．
// patterns の名前はケース ID の末尾になるため，配列の位置や表示名とは独立して保つ．
export const integrationCases = {
  getVideoInfoCancellation: {
    testFile: 'test/integration/tools/getVideoInfoCancellation.test.ts',
    cases: {
      propagation: {
        id: 'integration.getVideoInfoCancellation.propagation',
        title: 'propagates MCP cancellation through the tool to fetch',
        condition: 'A real MCP client starts a tool call whose YouTube fetch remains pending.',
        expectedResult:
          'Aborts the fetch signal, rejects the client call, and logs one cancelled API completion and one cancelled tool completion.',
        patterns: {
          clientAbort: {
            label: 'client cancellation',
            condition: 'The client aborts the signal passed to callTool.',
          },
          connectionClose: {
            label: 'connection closure',
            condition: 'The client closes its connection.',
          },
        },
      },
    },
  },
  caseCheck: {
    testFile: 'test/integration/cases/check.test.ts',
    cases: {
      collectsRegistrations: {
        id: 'integration.caseCheck.collectsRegistrations',
        title: 'collects nested patterns and skipped tests without executing test callbacks',
        condition:
          'The command runs from another directory against a temporary project with two each patterns, a skipped test, and a pending test; test bodies and lifecycle hooks throw if executed.',
        expectedResult:
          'The command exits with code 0, reports four matching registrations, and writes no error output.',
      },
      collectionErrors: {
        id: 'integration.caseCheck.collectionErrors',
        title: 'reports collection failures before comparing registrations',
        condition: 'The command collects a temporary project with a registration error.',
        expectedResult:
          'The command exits with code 1 and reports the collection error without reporting registration mismatches or success.',
        patterns: {
          module: {
            label: 'module evaluation failure',
            condition: 'The test module throws at its top level.',
          },
          suite: {
            label: 'suite registration failure',
            condition: 'A describe callback throws while registering tests.',
          },
          only: {
            label: 'focused test',
            condition: 'The test module registers an it.only test.',
          },
        },
      },
      missingRegistrations: {
        id: 'integration.caseCheck.missingRegistrations',
        title: 'fails when defined patterns are not registered',
        condition:
          'The temporary project defines two each patterns but registers only its skipped and pending tests.',
        expectedResult:
          'The command exits with code 1 and reports both missing pattern IDs with their relative test file path.',
      },
      noRegistrations: {
        id: 'integration.caseCheck.noRegistrations',
        title: 'rejects an empty collection before comparing registrations',
        condition: 'The temporary project contains definitions but no matching test files.',
        expectedResult:
          'The command exits with code 1 and reports that no tests were collected without reporting registration mismatches or success.',
      },
      unsupportedArguments: {
        id: 'integration.caseCheck.unsupportedArguments',
        title: 'rejects arguments instead of silently accepting a partial check',
        condition: 'The command receives a unit argument.',
        expectedResult:
          'The command exits with code 1, explains that arguments are unsupported, and does not report success.',
      },
    },
  },
  logging: {
    testFile: 'test/integration/logging/logger.test.ts',
    cases: {
      jsonOutput: {
        id: 'integration.logging.jsonOutput',
        title:
          'writes complete JSON to stderr, filters levels, and omits context outside an operation',
        condition:
          'A child process logs inside and outside an operation at info level, then logs after shutdown.',
        expectedResult:
          'Only the two eligible records are written as complete JSON to stderr; stdout is empty and operation context is absent outside the operation.',
      },
      callsitesAndCauses: {
        id: 'integration.logging.callsitesAndCauses',
        title:
          'records normal callsites and application error stacks while summarizing external causes',
        condition:
          'Normal logging and an application error originate in separate functions, with an external vendor error as the cause.',
        expectedResult:
          'Records retain the logging callsites and application error origin, format message parameters, and include only the external cause name and code.',
      },
      explicitMethodLevels: {
        id: 'integration.logging.explicitMethodLevels',
        title: 'uses each explicit method level independently of the supplied error',
        condition:
          'All four log methods run with debug enabled and some receive errors with different recommended severities.',
        expectedResult:
          'The debug, info, warn, and error methods emit levels 20, 30, 40, and 50 respectively, regardless of the supplied error.',
      },
      applicationErrorSerialization: {
        id: 'integration.logging.applicationErrorSerialization',
        title:
          'serializes application errors at the selected severity with their formatted message',
        condition:
          'A warn call receives an HTTP 403 application error whose cause contains a private vendor message.',
        expectedResult:
          'One level-40 record contains the formatted message, variables, source, stack, and nested error summary without exposing the private cause message.',
      },
      circularExternalCauses: {
        id: 'integration.logging.circularExternalCauses',
        title:
          'omits external cause messages, stacks, and extra properties and truncates cycles even for unexpected failures',
        condition:
          'Unexpected and response-body application errors share an external cause with a self-reference and private properties.',
        expectedResult:
          'Both records retain only the allowed cause fields and a circular marker; private messages and response properties are omitted.',
      },
      apiKeyMasking: {
        id: 'integration.logging.apiKeyMasking',
        title:
          'masks the configured API key in messages, variables, application error stacks, and cause codes',
        condition:
          'The configured API key contains quotes and a backslash and occurs in messages, nested variables, error stacks, and a cause code.',
        expectedResult:
          'Each emitted occurrence is redacted in valid JSON, stdout stays empty, and the original application error and cause remain unchanged.',
      },
      boundedStderrQueue: {
        id: 'integration.logging.boundedStderrQueue',
        title: 'bounds a stalled stderr queue without blocking other work',
        condition:
          'The child logs 2,000 large records while the parent temporarily stops reading stderr.',
        expectedResult:
          'Other work remains responsive, fewer than 2,000 records are retained, stderr stays within 256 KiB, and shutdown succeeds.',
      },
      sharedStderrLifetime: {
        id: 'integration.logging.sharedStderrLifetime',
        title: 'leaves stderr open after logger shutdown',
        condition: 'The child writes directly to stderr immediately after logger shutdown.',
        expectedResult:
          'The preceding log record and subsequent direct write are both observable, and the process exits successfully.',
      },
      shutdownWriteFailures: {
        id: 'integration.logging.shutdownWriteFailures',
        title: 'handles write failures during shutdown',
        condition: 'An asynchronous stderr write fails during shutdown before a later log attempt.',
        expectedResult:
          'Shutdown completes successfully with empty stdout; retryable failures retain the pending record only within the retry limit.',
        patterns: {
          eagainRecovered: {
            label: 'recovers after three EAGAIN failures',
            condition: 'The first three writes fail with EAGAIN.',
            expectedResult:
              'The process exits successfully with empty stdout, emits the pending record exactly once, and suppresses the late record.',
          },
          ebusyRecovered: {
            label: 'recovers after three EBUSY failures',
            condition: 'The first three writes fail with EBUSY.',
            expectedResult:
              'The process exits successfully with empty stdout, emits the pending record exactly once, and suppresses the late record.',
          },
          retryLimitExceeded: {
            label: 'stops after four EAGAIN failures',
            condition: 'The first four writes fail with EAGAIN, exceeding the retry limit.',
            expectedResult:
              'The process exits successfully with empty stdout and stderr after abandoning output.',
          },
          epipeStopped: {
            label: 'stops after an EPIPE failure',
            condition: 'The first write fails with the non-retryable EPIPE code.',
            expectedResult:
              'The process exits successfully with empty stdout and stderr after abandoning output.',
          },
        },
      },
    },
  },
  getVideoInfo: {
    testFile: 'test/integration/tools/getVideoInfo.test.ts',
    cases: {
      successfulResponse: {
        id: 'integration.getVideoInfo.successfulResponse',
        title: 'converts a YouTube API response into an MCP result for a video URL',
        condition:
          'A shortened video URL with a start time is supplied and fetch returns complete valid YouTube metadata.',
        expectedResult:
          'The MCP result contains normalized video metadata and matching JSON text; one GET request uses the normalized ID, API key, and required parts, and a success completion is logged.',
      },
      invalidVideo: {
        id: 'integration.getVideoInfo.invalidVideo',
        title: 'returns an input error without fetching for an invalid video',
        condition: 'The video string is neither a valid URL nor a valid video ID.',
        expectedResult:
          'One MCP error and one failure completion identify input error 2001, and fetch is never called.',
      },
      httpFailure: {
        id: 'integration.getVideoInfo.httpFailure',
        title: 'returns an MCP error for an unsuccessful HTTP response',
        condition: 'The YouTube request returns HTTP 403.',
        expectedResult:
          'One MCP error and one failure completion report the HTTP status after exactly one fetch call.',
      },
      noVideos: {
        id: 'integration.getVideoInfo.noVideos',
        title: 'returns an MCP error when the API response contains no videos',
        condition: 'The YouTube response contains an empty items array.',
        expectedResult:
          'One MCP error and one failure completion identify error 3005 after exactly one fetch call.',
      },
      absentMetadata: {
        id: 'integration.getVideoInfo.absentMetadata',
        title: 'returns all output fields when optional metadata is absent',
        condition: 'The API supplies only the required video ID and omits all optional metadata.',
        expectedResult:
          'All output keys are present, missing values become null or an empty thumbnail array, and the structured result matches its JSON text.',
      },
      invalidResponse: {
        id: 'integration.getVideoInfo.invalidResponse',
        title: 'distinguishes a successful API request from a failed response validation',
        condition:
          'The HTTP request and JSON decoding succeed, but the response contains a numeric video ID.',
        expectedResult:
          'Request completion is logged as successful, while one tool failure reports YOUTUBE_RESPONSE_INVALID with code 3006.',
      },
      allValidationDetails: {
        id: 'integration.getVideoInfo.allValidationDetails',
        title: 'logs all validation details while returning one fixed MCP error',
        condition:
          'One response contains an invalid title, a fractional negative thumbnail width, and an invalid duration.',
        expectedResult:
          'The MCP client receives one fixed error 3006; one completion log retains all four validation details without copying private input values.',
      },
      invalidJsonBody: {
        id: 'integration.getVideoInfo.invalidJsonBody',
        title: 'returns a body error without exposing an invalid JSON response',
        condition: 'An HTTP 200 response body contains private text that is not valid JSON.',
        expectedResult:
          'The MCP result identifies body error 3004, excludes the response text, and records request completion as a failure.',
      },
      networkFailure: {
        id: 'integration.getVideoInfo.networkFailure',
        title: 'returns a network error without exposing the external failure',
        condition: 'Fetch rejects with a TypeError whose private message contains the API key.',
        expectedResult:
          'The MCP result identifies network error 3002 without exposing the key, and the warning retains the original cause object.',
      },
    },
  },
  registerGetVideoInfo: {
    testFile: 'test/integration/tools/registerGetVideoInfo.test.ts',
    cases: {
      toolDefinition: {
        id: 'integration.registerGetVideoInfo.toolDefinition',
        title: 'publishes a read-only tool with required input and output fields',
        condition:
          'An MCP client lists tools after registration against the real SDK and an in-memory transport.',
        expectedResult:
          'Exactly one read-only tool exposes only the required video input and all required output fields; no API key is published and no handler runs.',
      },
      serverApiKey: {
        id: 'integration.registerGetVideoInfo.serverApiKey',
        title: 'passes the video, server API key, and request signal to the handler',
        condition:
          'The client calls the registered tool with a valid video and a client-supplied apiKey property.',
        expectedResult:
          'The handler receives the video, server-configured API key, and SDK request signal exactly once, and its successful structured content and JSON text are returned.',
      },
      invalidInputType: {
        id: 'integration.registerGetVideoInfo.invalidInputType',
        title: 'rejects invalid video input before calling the handler',
        condition:
          'A client supplies an argument object that does not satisfy the required string video input.',
        expectedResult: 'The SDK returns an input validation error without invoking the handler.',
        patterns: {
          missingVideo: {
            label: 'missing video',
            condition: 'The arguments object has no video property.',
          },
          numericVideo: {
            label: 'numeric video',
            condition: 'The video property is a number.',
          },
          nullVideo: {
            label: 'null video',
            condition: 'The video property is null.',
          },
        },
      },
      emptyVideo: {
        id: 'integration.registerGetVideoInfo.emptyVideo',
        title: 'delegates an empty string to the handler for video validation',
        condition:
          'The client supplies an empty string as the video and the handler returns a video validation failure.',
        expectedResult:
          'String schema validation allows the call, the handler receives the empty string and configured API key exactly once, and its error reaches the client.',
      },
      invalidOutput: {
        id: 'integration.registerGetVideoInfo.invalidOutput',
        title: 'rejects invalid successful output',
        condition:
          'The handler reports success but supplies structured content that violates the registered output schema.',
        expectedResult: 'The SDK returns an output validation error.',
        patterns: {
          missingFields: {
            label: 'missing fields',
            condition: 'The result contains only videoId and omits the other required output keys.',
          },
          negativeDuration: {
            label: 'negative duration',
            condition: 'durationSeconds is -1.',
          },
          fractionalDuration: {
            label: 'fractional duration',
            condition: 'durationSeconds is 1.5.',
          },
          negativeThumbnailWidth: {
            label: 'negative thumbnail width',
            condition: 'A thumbnail width is -1.',
          },
          fractionalThumbnailHeight: {
            label: 'fractional thumbnail height',
            condition: 'A thumbnail height is 1.5.',
          },
        },
      },
      zeroAndNullableOutput: {
        id: 'integration.registerGetVideoInfo.zeroAndNullableOutput',
        title: 'accepts zero dimensions and nullable output fields',
        condition:
          'The handler returns zero duration and thumbnail width, a null thumbnail height, and nullable metadata fields.',
        expectedResult:
          'The SDK accepts the response as successful and preserves its structured content.',
      },
    },
  },
} as const satisfies CaseCatalog
