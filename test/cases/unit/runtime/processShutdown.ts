import type { CaseSuite } from '#test/cases/types'

/** Stable IDs and descriptions for process exit policy unit tests. */
export const processShutdownSuite = {
  testFile: 'test/unit/runtime/processShutdown.test.ts',
  cases: {
    synchronousStop: {
      id: 'unit.processShutdown.synchronousStop',
      title: 'starts cleanup synchronously and shares completion across repeated stop requests',
      condition:
        'Cleanup synchronously requests another stop, and the first caller requests a different stop while cleanup is pending.',
      expectedResult:
        'Stopping becomes true before cleanup, all stop calls return the same completion promise, and only the first reason sets the exit code, logs, starts cleanup, and schedules a deadline.',
    },
    waitsForLogging: {
      id: 'unit.processShutdown.waitsForLogging',
      title: 'resolves completion only after logging has shut down',
      condition: 'Cleanup completes but shutdownLogging remains pending until released.',
      expectedResult: 'The shared stop promise stays pending until logging is shut down.',
    },
    unrefDeadline: {
      id: 'unit.processShutdown.unrefDeadline',
      title: 'does not keep the process alive solely for its deadline timer',
      condition: 'Shutdown schedules the deadline using a real Node.js timer.',
      expectedResult:
        'The timeout handle is unreferenced, so it does not by itself prevent natural process exit.',
    },
    existingExitCode: {
      id: 'unit.processShutdown.existingExitCode',
      title: 'preserves a previously set nonzero process exit code',
      condition: 'A nonzero exit code is already set before a signal requests shutdown.',
      expectedResult:
        'The existing exit code is retained for the process and the stop notification.',
    },
    pendingAndFailure: {
      id: 'unit.processShutdown.pendingAndFailure',
      title: 'reports a failed cleanup only after all other cleanup completes',
      condition: 'One cleanup rejects while another cleanup is blocked on a gate.',
      expectedResult:
        'Log shutdown is deferred until the remaining cleanup completes, then the original error is reported and log shutdown begins once.',
    },
    deadline: {
      id: 'unit.processShutdown.deadline',
      title: 'forces termination after the shared deadline when cleanup remains pending',
      condition: 'A cleanup promise remains unresolved when the deadline expires.',
      expectedResult:
        'No forced action occurs before 1000 milliseconds; at the deadline the transport deadline callback, log abort, and process exit occur in order.',
    },
    deadlineFailure: {
      id: 'unit.processShutdown.deadlineFailure',
      title: 'aborts logging and exits even when forced transport closure throws',
      condition: 'The optional deadline callback throws while cleanup remains pending.',
      expectedResult:
        'The callback error propagates after log abort and process exit, preserving the selected exit code.',
    },
  },
} as const satisfies CaseSuite
