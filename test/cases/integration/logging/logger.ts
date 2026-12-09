import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const loggingSuite = {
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
      title: 'serializes application errors at the selected severity with their formatted message',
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
    geminiApiKeyMasking: {
      id: 'integration.logging.geminiApiKeyMasking',
      title: 'masks the configured Gemini API key in the same scenario',
      condition:
        'Only YOUTUBE_MCP_GEMINI_API_KEY is configured, with surrounding whitespace, and its value contains quotes and a backslash.',
      expectedResult:
        'Neither the raw nor the JSON-escaped key appears in stderr, the message and variables show the redaction marker, and stdout stays empty.',
    },
    boundedStderrQueue: {
      id: 'integration.logging.boundedStderrQueue',
      title: 'bounds a stalled stderr queue without blocking other work',
      condition:
        'The child logs 2,000 sequentially numbered records containing multibyte characters while the parent temporarily stops reading stderr.',
      expectedResult:
        'Other work remains responsive, the retained initial records preserve their event and msg values and order, fewer than 2,000 records fit within 256 KiB, stderr ends with a newline, and shutdown succeeds.',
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
} as const satisfies CaseSuite
