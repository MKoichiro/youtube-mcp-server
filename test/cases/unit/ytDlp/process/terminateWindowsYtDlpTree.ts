import type { CaseSuite } from '#test/cases/types'

/** Cover the Windows command used to stop a process. */
export const terminateWindowsYtDlpTreeSuite = {
  testFile: 'test/unit/ytDlp/process/terminateWindowsYtDlpTree.test.ts',
  cases: {
    dispatch: {
      id: 'unit.terminateWindowsYtDlpTree.dispatch',
      title: 'runs the system tree termination utility for a live child',
      condition: 'The runtime is Windows and the current child has a PID.',
      expectedResult:
        'Passes that PID, the tree and force flags, and the timeout directly to the absolute executable path; returns sent on success.',
      patterns: {
        drive: {
          label: 'minimum timeout',
          condition: 'SystemRoot is a drive path containing spaces.',
        },
        share: { label: 'maximum timeout', condition: 'SystemRoot is a UNC path.' },
      },
    },
    absent: {
      id: 'unit.terminateWindowsYtDlpTree.absent',
      title: 'returns absent for a child without a PID',
      condition: 'No PID was assigned to the child.',
      expectedResult: 'Returns absent without invoking the command.',
    },
    exited: {
      id: 'unit.terminateWindowsYtDlpTree.exited',
      title: 'avoids sending a command for an exited leader',
      condition: 'The child handle already shows termination.',
      expectedResult: 'Returns leader-exited without invoking the command.',
      patterns: {
        code: { label: 'exit code zero', condition: 'An exit code is recorded.' },
        signal: { label: 'exit signal', condition: 'A signal is recorded.' },
      },
    },
    invalidPid: {
      id: 'unit.terminateWindowsYtDlpTree.invalidPid',
      title: 'rejects an invalid PID',
      condition: 'The supplied PID does not safely identify a live child.',
      expectedResult: 'Throws a range error without invoking the command.',
      patterns: {
        zero: { label: 'zero', condition: 'The PID is zero.' },
        one: { label: 'one', condition: 'The PID is one.' },
        negative: { label: 'negative', condition: 'The PID is negative.' },
        fraction: { label: 'fraction', condition: 'The PID is fractional.' },
        unsafe: { label: 'unsafe integer', condition: 'The PID exceeds the safe integer range.' },
      },
    },
    invalidTime: {
      id: 'unit.terminateWindowsYtDlpTree.invalidTime',
      title: 'rejects an invalid command timeout',
      condition: 'The child is running but the timeout is outside the supported timer range.',
      expectedResult: 'Throws a range error without invoking the command.',
      patterns: {
        zero: { label: 'disabled timeout', condition: 'The timeout is zero.' },
        negative: { label: 'negative', condition: 'The timeout is negative.' },
        fraction: { label: 'fraction', condition: 'The timeout is fractional.' },
        overflow: {
          label: 'overflow',
          condition: 'The timeout exceeds the maximum supported timer delay.',
        },
      },
    },
    invalidRoot: {
      id: 'unit.terminateWindowsYtDlpTree.invalidRoot',
      title: 'requires an absolute system root',
      condition: 'The supplied system root cannot identify the command by absolute path.',
      expectedResult: 'Rejects without falling back to a command lookup.',
      patterns: {
        missing: { label: 'missing variable', condition: 'SystemRoot is unset.' },
        relative: { label: 'relative path', condition: 'SystemRoot is relative.' },
        driveRelative: {
          label: 'drive-relative path',
          condition: 'A drive is specified but the path is relative to its current directory.',
        },
        rooted: {
          label: 'root-relative path',
          condition: 'The path starts with a separator but lacks a drive or share.',
        },
      },
    },
    wrongPlatform: {
      id: 'unit.terminateWindowsYtDlpTree.wrongPlatform',
      title: 'rejects use on a POSIX platform',
      condition: 'The runtime platform is Linux.',
      expectedResult: 'Rejects without invoking the command.',
    },
    inFlight: {
      id: 'unit.terminateWindowsYtDlpTree.inFlight',
      title: 'preserves the result of the dispatched command',
      condition: 'The command has started and the child exits before its callback runs.',
      expectedResult:
        'Returns the actual command outcome without reclassifying it as an already exited leader.',
      patterns: {
        success: {
          label: 'command succeeds',
          condition: 'The command reports success after the child exits.',
        },
        status: { label: 'exit failure', condition: 'The command reports a nonzero exit code.' },
        timedOut: { label: 'timeout', condition: 'The command is terminated due to a timeout.' },
      },
    },
    startupError: {
      id: 'unit.terminateWindowsYtDlpTree.startupError',
      title: 'preserves a command startup failure',
      condition: 'The system executable cannot be started.',
      expectedResult: 'Rejects with that exact error.',
    },
  },
} as const satisfies CaseSuite
