import type { CaseSuite } from '#test/cases/types'

/** Case definitions for the corresponding test file. Keep IDs and pattern keys stable. */
export const runToolSuite = {
  testFile: 'test/unit/tools/runTool.test.ts',
  cases: {
    successResult: {
      id: 'unit.runTool.successResult',
      title: 'converts a successful result into structured and text output',
      condition: 'The handler resolves with a successful result.',
      expectedResult:
        'Calls the handler once with the request signal inside a log context named after the tool, returns the same data as structuredContent and JSON text, and logs one start and one successful completion.',
    },
    failureResult: {
      id: 'unit.runTool.failureResult',
      title: 'converts a failed result into an error response logged at its level',
      condition: 'The handler resolves with YOUTUBE_NETWORK_ERROR.',
      expectedResult:
        'Returns only the public message and code, and logs one failed completion at the warn level of the error with the same error object.',
    },
    unexpectedError: {
      id: 'unit.runTool.unexpectedError',
      title: 'hides unexpected handler errors behind UNEXPECTED_ERROR',
      condition: 'The handler fails with an Error containing private details.',
      expectedResult:
        'Returns the fixed UNEXPECTED_ERROR response without the private details, and logs one error completion that retains the original cause.',
      patterns: {
        rejection: {
          label: 'a rejected promise',
          condition: 'The handler returns a rejected promise.',
        },
        synchronousThrow: {
          label: 'a synchronous throw',
          condition: 'The handler throws before returning a promise.',
        },
      },
    },
    jsonSerializationFailure: {
      id: 'unit.getVideoInfo.jsonSerializationFailure',
      title: 'reports a failure if output JSON serialization throws',
      condition: 'The handler succeeds with data whose toJSON method throws.',
      expectedResult:
        'A fixed UNEXPECTED_ERROR response is returned; the logged error retains the original cause, and no success log is emitted.',
    },
    timingAndLifecycle: {
      id: 'unit.getVideoInfo.timingAndLifecycle',
      title: 'logs one start and one completion with the elapsed duration',
      condition: 'A successful call runs with mocked start and end times 25 ms apart.',
      expectedResult:
        'Exactly one start and one successful completion record are emitted, with durationMs 25 and no other fields.',
    },
    preCancelled: {
      id: 'unit.getVideoInfoCancellation.preCancelled',
      title: 'skips all processing for an already cancelled request',
      condition: 'The request signal is aborted before runTool is called.',
      expectedResult:
        'Rejects with the request reason without calling the handler or creating a log context, and logs nothing.',
    },
    pendingHandler: {
      id: 'unit.getVideoInfoCancellation.pendingFetch',
      title: 'propagates cancellation without creating an unexpected error',
      condition:
        'The request is cancelled while the handler is pending, and the handler then rejects with another error.',
      expectedResult:
        'Rejects with the request reason instead of the handler error, and logs one cancelled completion without the reason or an error.',
    },
    completedHandler: {
      id: 'unit.runTool.completedHandler',
      title: 'discards a handler result when cancellation is observed after it resolves',
      condition:
        'The request is aborted while the handler is running, and the handler still resolves with a successful result.',
      expectedResult:
        'Rejects with the request reason, logs one cancelled completion without the reason, and logs no success.',
    },
    waitForRunningCalls: {
      id: 'unit.runTool.waitForRunningCalls',
      title: 'waits until every running call settles regardless of its outcome',
      condition:
        'Two calls are running when waitForTools is called; one later succeeds and the other is cancelled.',
      expectedResult:
        'waitForTools stays pending until both calls settle and then resolves, while each call keeps its own outcome.',
    },
    waitScope: {
      id: 'unit.runTool.waitScope',
      title: 'waits only for calls of the same runner that were running when called',
      condition:
        'A call starts on another runner and a call starts after waitForTools is called, while the first call is still running.',
      expectedResult:
        'waitForTools resolves when the first call settles, while the later call and the call on the other runner are still running.',
    },
  },
} as const satisfies CaseSuite
