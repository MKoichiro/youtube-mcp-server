import type { CaseSuite } from '#test/cases/types'

/** Verify stage logging and propagation of transcript results, exceptions and cancellation reasons. */
export const runTranscriptStageSuite = {
  testFile: 'test/unit/tools/getVideoTranscript/runTranscriptStage.test.ts',
  cases: {
    result: {
      id: 'unit.runTranscriptStage.result',
      title: 'records the outcome and returns the original result',
      condition: 'The stage resolves while its request is active.',
      expectedResult:
        'Logs the start before running the stage and one completion with its outcome and elapsed time. Only the stage name is passed as a log parameter. Returns the same result object.',
      patterns: {
        success: {
          label: 'successful preparation',
          condition: 'Preparation returns a private path.',
        },
        failure: {
          label: 'known list failure',
          condition: 'The list result contains an error with a private cause.',
        },
      },
    },
    exception: {
      id: 'unit.runTranscriptStage.exception',
      title: 'records failure and propagates the original exception',
      condition: 'The download stage fails while its request is active.',
      expectedResult:
        'Records one start and one failure completion with elapsed time. Rejects with the original exception and omits it from both records.',
      patterns: {
        synchronous: {
          label: 'synchronous throw',
          condition: 'The operation throws before returning a promise.',
        },
        rejected: {
          label: 'rejected promise',
          condition: 'The operation returns a rejected promise.',
        },
      },
    },
    abortedBeforeStart: {
      id: 'unit.runTranscriptStage.abortedBeforeStart',
      title: 'skips a stage when the request is already aborted',
      condition: 'The request has an abort reason before the stage is started.',
      expectedResult: 'Rejects with that reason without invoking the operation or logging a stage.',
    },
    abortedDuringStage: {
      id: 'unit.runTranscriptStage.abortedDuringStage',
      title: 'records cancellation when the request aborts during a stage',
      condition:
        'The request is aborted after the download starts and before the operation settles.',
      expectedResult:
        'Records one start and one cancelled completion with elapsed time. Rejects with the original abort reason and omits both the reason and the operation outcome from log parameters.',
      patterns: {
        success: {
          label: 'successful result',
          condition: 'The operation resolves with subtitle text.',
        },
        failure: {
          label: 'known failure',
          condition: 'The operation resolves with a failure result.',
        },
        rejected: {
          label: 'exception',
          condition: 'The operation rejects with a different reason.',
        },
      },
    },
  },
} satisfies CaseSuite
