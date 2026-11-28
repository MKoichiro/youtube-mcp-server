import type { CaseSuite } from '#test/cases/types'

/** Cover sending signals to an active POSIX process group. */
export const signalRunningYtDlpGroupSuite = {
  testFile: 'test/unit/ytDlp/process/signalRunningYtDlpGroup.test.ts',
  cases: {
    send: {
      id: 'unit.signalRunningYtDlpGroup.send',
      title: 'addresses the running child group',
      condition: 'A live POSIX group leader has a valid PID.',
      expectedResult: 'Returns sent after sending the requested signal to the negative leader PID.',
      patterns: {
        term: { label: 'TERM', condition: 'A graceful stop is requested.' },
        kill: { label: 'KILL', condition: 'A forced stop is requested.' },
      },
    },
    noPid: {
      id: 'unit.signalRunningYtDlpGroup.noPid',
      title: 'skips a child that never started',
      condition: 'The child has no PID.',
      expectedResult: 'Returns absent without sending a signal.',
    },
    invalid: {
      id: 'unit.signalRunningYtDlpGroup.invalid',
      title: 'refuses an invalid group leader PID',
      condition: 'The handle contains a PID that cannot safely identify a child group.',
      expectedResult: 'Throws a range error without calling the system signal function.',
      patterns: {
        zero: { label: 'zero', condition: 'The PID is zero.' },
        one: { label: 'one', condition: 'The PID is one.' },
        negative: { label: 'negative', condition: 'The PID is negative.' },
        fraction: { label: 'fraction', condition: 'The PID is fractional.' },
        unsafe: { label: 'unsafe integer', condition: 'The PID exceeds the safe integer range.' },
      },
    },
    exited: {
      id: 'unit.signalRunningYtDlpGroup.exited',
      title: 'avoids a stale PID after the leader exits',
      condition: 'The handle already records the exit.',
      expectedResult: 'Returns leader-exited without calling the system signal function.',
      patterns: {
        code: { label: 'exit code', condition: 'The child exited with code zero.' },
        signal: { label: 'exit signal', condition: 'The child terminated by signal.' },
      },
    },
    disappeared: {
      id: 'unit.signalRunningYtDlpGroup.disappeared',
      title: 'reports a missing group during delivery',
      condition: 'Sending the signal fails with ESRCH.',
      expectedResult: 'Returns absent.',
    },
    denied: {
      id: 'unit.signalRunningYtDlpGroup.denied',
      title: 'preserves a signal delivery failure',
      condition: 'The operating system rejects the signal with EPERM.',
      expectedResult: 'Throws the original permission error.',
    },
    windows: {
      id: 'unit.signalRunningYtDlpGroup.windows',
      title: 'rejects POSIX group signaling on Windows',
      condition: 'The runtime platform is Windows.',
      expectedResult: 'Throws without calling the system signal function.',
    },
    realGroup: {
      id: 'unit.signalRunningYtDlpGroup.realGroup',
      title: 'delivers TERM to the owned group only',
      condition:
        'A detached leader and its child are ready; a separate detached control process waits for input.',
      expectedResult:
        'The leader and its child both report TERM; the unrelated test process answers normally.',
    },
    realKill: {
      id: 'unit.signalRunningYtDlpGroup.realKill',
      title: 'delivers KILL to a dedicated group leader',
      condition: 'A detached test process without children is ready.',
      expectedResult: 'The process closes with SIGKILL.',
    },
  },
} as const satisfies CaseSuite
