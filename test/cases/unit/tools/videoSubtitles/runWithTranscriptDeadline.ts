import type { CaseSuite } from '#test/cases/types'

/** Check transcript request deadlines, cancellation, results and cleanup. */
export const runWithTranscriptDeadlineSuite = {
  testFile: 'test/unit/tools/videoSubtitles/runWithTranscriptDeadline.test.ts',
  cases: {
    beforeDeadline: {
      id: 'unit.runWithTranscriptDeadline.beforeDeadline',
      title: 'returns the same result and releases the abort listener',
      condition: 'The clock advances by 49,999 ms and synchronous work checks the deadline.',
      expectedResult:
        'The signal remains active, the original success is returned, and the abort listener is released.',
    },
    apiTimeout: {
      id: 'unit.runWithTranscriptDeadline.apiTimeout',
      title: 'preserves an API timeout returned within the request budget',
      condition: 'The operation resolves with a YouTube API timeout result.',
      expectedResult: 'Returns that same failure object.',
    },
    alternatives: {
      id: 'unit.runWithTranscriptDeadline.alternatives',
      title: 'keeps the complete alternatives on a no-match failure',
      condition: 'The operation returns error 3119 with a validated list before expiry.',
      expectedResult:
        'Both deadline functions preserve the original result and the type of its data.',
    },
    expiredAlternatives: {
      id: 'unit.runWithTranscriptDeadline.expiredAlternatives',
      title: 'discards alternatives when the request expires',
      condition: 'The operation reaches the deadline before returning the no-match result.',
      expectedResult: 'Returns error 3118 without the late list.',
    },
    incomplete: {
      id: 'unit.runWithTranscriptDeadline.incomplete',
      title: 'does not add a list to an incomplete response',
      condition: 'The operation reports a gap before the deadline.',
      expectedResult: 'Returns the same 3120 failure without data.',
    },
    exception: {
      id: 'unit.runWithTranscriptDeadline.exception',
      title: 'propagates an unrelated timeout exception',
      condition: 'The operation fails with an independent TimeoutError before the deadline.',
      expectedResult: 'Rejects with the original exception.',
      patterns: {
        synchronous: { label: 'synchronous throw', condition: 'The operation throws immediately.' },
        asynchronous: {
          label: 'promise rejection',
          condition: 'The operation returns a rejected promise.',
        },
      },
    },
    abortedBeforeStart: {
      id: 'unit.runWithTranscriptDeadline.abortedBeforeStart',
      title: 'skips work after client cancellation',
      condition: 'The request signal is already aborted.',
      expectedResult:
        'Rejects with the original cancellation reason without calling the operation.',
    },
    interruptWait: {
      id: 'unit.runWithTranscriptDeadline.interruptWait',
      title: 'ends the wait on client cancellation',
      condition: 'The operation stays pending after the client aborts.',
      expectedResult:
        'The operation signal carries the client reason and the response rejects with the same reason.',
    },
    timerExpiry: {
      id: 'unit.runWithTranscriptDeadline.timerExpiry',
      title: 'ends the wait when the timer reaches the deadline',
      condition: 'The operation stays pending as the timer advances from 49,999 to 50,000 ms.',
      expectedResult:
        'The operation signal aborts at the deadline and the response reports error 3118.',
    },
    earlyNotification: {
      id: 'unit.runWithTranscriptDeadline.earlyNotification',
      title: 'waits for the original deadline after an early timer notification',
      condition: 'The timer fires at 49,999.5 ms on the monotonic clock.',
      expectedResult:
        'The signal remains active. The next timer notification at the deadline aborts the signal and the response reports error 3118.',
    },
    cancelAfterEarlyNotification: {
      id: 'unit.runWithTranscriptDeadline.cancelAfterEarlyNotification',
      title: 'clears the replacement timer on client cancellation',
      condition: 'The client cancels after the first timer fires early.',
      expectedResult: 'The response rejects with the client reason and no timer remains active.',
    },
    checkpointExpiry: {
      id: 'unit.runWithTranscriptDeadline.checkpointExpiry',
      title: 'stops synchronous work at the original deadline',
      condition: 'Successive checkpoints observe 20,000 and 50,000 ms without timer delivery.',
      expectedResult: 'The second checkpoint stops execution and the response reports error 3118.',
    },
    overdueResult: {
      id: 'unit.runWithTranscriptDeadline.overdueResult',
      title: 'checks the deadline before returning a result',
      condition:
        'The clock advances to the deadline inside an operation that returns without checking it.',
      expectedResult: 'The response reports error 3118.',
    },
    cancellationWins: {
      id: 'unit.runWithTranscriptDeadline.cancellationWins',
      title: 'preserves client cancellation when expiry has already been signaled',
      condition: 'The timer fires, then the client aborts before the response settles.',
      expectedResult: 'The response rejects with the client reason.',
    },
    independentRequests: {
      id: 'unit.runWithTranscriptDeadline.independentRequests',
      title: 'applies a separate deadline to each request',
      condition: 'Two operations start 20,000 ms apart and remain pending.',
      expectedResult:
        'The first request times out while the second is still active and can be cancelled.',
    },
  },
} satisfies CaseSuite
