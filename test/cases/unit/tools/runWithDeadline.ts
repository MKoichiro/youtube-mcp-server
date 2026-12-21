import type { CaseSuite } from '#test/cases/types'

/** Check the shared tool deadline with a caller-supplied time limit and timeout failure. */
export const runWithDeadlineSuite = {
  testFile: 'test/unit/tools/runWithDeadline.test.ts',
  cases: {
    beforeDeadline: {
      id: 'unit.runWithDeadline.beforeDeadline',
      title: 'returns the same result and releases the abort listener',
      condition:
        'With a 4,500 ms limit, the clock advances by 4,499 ms and synchronous work checks the deadline.',
      expectedResult:
        'The signal remains active, the original success is returned, the timeout failure is not created, and the abort listener is released.',
    },
    operationFailure: {
      id: 'unit.runWithDeadline.operationFailure',
      title: 'preserves a failure returned within the time limit',
      condition: 'The operation resolves with a YouTube API timeout result.',
      expectedResult: 'Returns that same failure object without creating the timeout failure.',
    },
    failureData: {
      id: 'unit.runWithDeadline.failureData',
      title: 'preserves typed failure data without changing the default result',
      condition: 'One operation returns a failure with data and another returns a plain result.',
      expectedResult:
        'Keeps the original failure and its data type. Plain operations require no failure data type.',
    },
    exception: {
      id: 'unit.runWithDeadline.exception',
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
      id: 'unit.runWithDeadline.abortedBeforeStart',
      title: 'skips work after client cancellation',
      condition: 'The request signal is already aborted.',
      expectedResult:
        'Rejects with the original cancellation reason without calling the operation.',
    },
    interruptWait: {
      id: 'unit.runWithDeadline.interruptWait',
      title: 'ends the wait on client cancellation',
      condition: 'The operation stays pending after the client aborts.',
      expectedResult:
        'The operation signal carries the client reason and the response rejects with the same reason.',
    },
    timerExpiry: {
      id: 'unit.runWithDeadline.timerExpiry',
      title: 'returns the supplied timeout failure when the timer reaches the limit',
      condition: 'The operation stays pending as the timer advances from 4,499 to 4,500 ms.',
      expectedResult:
        'The operation signal aborts at the limit, and the response is the failure created once from the configured limit.',
    },
    earlyNotification: {
      id: 'unit.runWithDeadline.earlyNotification',
      title: 'waits for the original deadline after an early timer notification',
      condition: 'The timer fires at 4,499.5 ms on the monotonic clock.',
      expectedResult:
        'The signal remains active. The next timer notification at the deadline aborts the signal and the response is the timeout failure.',
    },
    cancelAfterEarlyNotification: {
      id: 'unit.runWithDeadline.cancelAfterEarlyNotification',
      title: 'clears the replacement timer on client cancellation',
      condition: 'The client cancels after the first timer fires early.',
      expectedResult: 'The response rejects with the client reason and no timer remains active.',
    },
    checkpointExpiry: {
      id: 'unit.runWithDeadline.checkpointExpiry',
      title: 'stops synchronous work at the original deadline',
      condition: 'Successive checkpoints observe 2,000 and 4,500 ms without timer delivery.',
      expectedResult:
        'The second checkpoint stops execution and the response is the timeout failure.',
    },
    overdueResult: {
      id: 'unit.runWithDeadline.overdueResult',
      title: 'checks the deadline before returning a result',
      condition:
        'The clock advances to the deadline inside an operation that returns without checking it.',
      expectedResult: 'The response is the timeout failure.',
    },
    cancellationWins: {
      id: 'unit.runWithDeadline.cancellationWins',
      title: 'preserves client cancellation when expiry has already been signaled',
      condition: 'The timer fires, then the client aborts before the response settles.',
      expectedResult:
        'The response rejects with the client reason and the timeout failure is not created.',
    },
    independentLimits: {
      id: 'unit.runWithDeadline.independentLimits',
      title: 'applies each call its own limit and timeout failure',
      condition:
        'Two pending operations start together with limits of 4,500 ms and 9,000 ms and different timeout failures.',
      expectedResult:
        'Only the first call ends at 4,500 ms with its own failure. The second call stays active and can be cancelled.',
    },
    maximumLimit: {
      id: 'unit.runWithDeadline.maximumLimit',
      title: 'accepts the largest delay that Node timers support',
      condition: 'The time limit is 2,147,483,647 ms and the operation returns immediately.',
      expectedResult: 'Returns the original success without creating the timeout failure.',
    },
    invalidLimit: {
      id: 'unit.runWithDeadline.invalidLimit',
      title: 'rejects a time limit that Node timers cannot apply',
      condition: 'The time limit is not an integer from 1 to 2,147,483,647 ms.',
      expectedResult:
        'Rejects with a RangeError without calling the operation or starting a timer.',
      patterns: {
        zero: { label: 'zero', condition: 'The limit is 0 ms.' },
        fraction: { label: 'a fraction', condition: 'The limit is 4,500.5 ms.' },
        notANumber: { label: 'NaN', condition: 'The limit is NaN.' },
        aboveTimerMaximum: {
          label: 'above the timer maximum',
          condition: 'The limit is 2,147,483,648 ms.',
        },
      },
    },
  },
} satisfies CaseSuite
