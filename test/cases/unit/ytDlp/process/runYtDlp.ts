import type { CaseSuite } from '#test/cases/types'

/** Connect process startup, output monitoring and cancellation with termination checks. */
export const runYtDlpSuite = {
  testFile: 'test/unit/ytDlp/process/runYtDlp.test.ts',
  cases: {
    preAbort: {
      id: 'unit.runYtDlp.preAbort',
      title: 'stops synchronously before launch',
      condition: 'The request is already aborted.',
      expectedResult: 'Throws the request reason without starting a process.',
    },
    completed: {
      id: 'unit.runYtDlp.completed',
      title: 'returns process output and confirms closure',
      condition: 'A local Node.js child writes to both output pipes and exits.',
      expectedResult:
        'Returns both outputs and the original exit code; no stop is requested even after a later abort.',
      patterns: {
        success: { label: 'exit code zero', condition: 'The child exits successfully.' },
        nonzero: { label: 'nonzero exit code', condition: 'The child exits with code 7.' },
      },
    },
    race: {
      id: 'unit.runYtDlp.race',
      title: 'prioritizes request cancellation while settling the result',
      condition: 'The observation is complete but the request aborts in the same turn.',
      expectedResult: 'Rejects with the exact request reason.',
    },
    overflow: {
      id: 'unit.runYtDlp.overflow',
      title: 'reports overflow before cleanup completes',
      condition: 'A live child exceeds its stdout limit and keeps its pipes open.',
      expectedResult:
        'The result rejects before close; cleanup waits for TERM, confirms close and releases the pipes.',
    },
    escalation: {
      id: 'unit.runYtDlp.escalation',
      title: 'escalates after the graceful stop deadline',
      condition:
        'A cancelled child does not close during the TERM grace period, then closes after KILL.',
      expectedResult:
        'Returns the cancellation reason promptly and confirms closure after the second stop request.',
    },
    lostLeader: {
      id: 'unit.runYtDlp.lostLeader',
      title: 'reports an unconfirmed forced stop',
      condition:
        'The leader exits after the grace period but before a forced group request can be sent.',
      expectedResult: 'Keeps cancellation as the result and reports the failed cleanup separately.',
    },
    noClose: {
      id: 'unit.runYtDlp.noClose',
      title: 'reports the inability to confirm closure',
      condition:
        'There is no group to signal and the close event does not arrive before the final timeout.',
      expectedResult: 'Returns unconfirmed without repeating the group request.',
    },
    launchError: {
      id: 'unit.runYtDlp.launchError',
      title: 'preserves a startup error after close',
      condition: 'The child emits a startup error and closes without an assigned PID.',
      expectedResult: 'The result rejects with the same error and cleanup confirms closure.',
    },
    windows: {
      id: 'unit.runYtDlp.windows',
      title: 'uses the Windows tree request for cleanup',
      condition: 'A Windows request is cancelled while the child is active.',
      expectedResult:
        'The result preserves the cancellation reason and cleanup reports the tree request outcome.',
      patterns: {
        closed: {
          label: 'confirmed stop',
          condition: 'The tree request succeeds and the child closes.',
        },
        rejected: {
          label: 'command fails',
          condition: 'The tree request rejects with a separate error.',
        },
      },
    },
  },
} as const satisfies CaseSuite
