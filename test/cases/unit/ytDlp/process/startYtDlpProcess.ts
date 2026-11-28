import type { CaseSuite } from '#test/cases/types'

/** Check process spawn options and behavior observable through the returned handle. */
export const startYtDlpProcessSuite = {
  testFile: 'test/unit/ytDlp/process/startYtDlpProcess.test.ts',
  cases: {
    spawnOptions: {
      id: 'unit.startYtDlpProcess.spawnOptions',
      title: 'passes literal arguments and platform options to spawn',
      condition: 'The caller supplies an executable path and arguments containing spaces.',
      expectedResult:
        'Preserves argument boundaries, requests separate output pipes, and returns the spawn handle.',
      patterns: {
        linux: {
          label: 'Linux',
          condition: 'The runtime is Linux and a separate process group is requested.',
        },
        mac: {
          label: 'macOS',
          condition: 'The runtime is macOS and a separate process group is requested.',
        },
        windows: {
          label: 'Windows',
          condition: 'The runtime is Windows and a detached console is not requested.',
        },
      },
    },
    realOutput: {
      id: 'unit.startYtDlpProcess.realOutput',
      title: 'keeps real POSIX output streams and process status distinct',
      condition:
        'A local executable echoes its last argument on stdout, writes a diagnostic on stderr, and exits with status 7.',
      expectedResult:
        'The returned child has no input pipe and exposes the exact argument, diagnostic and exit status.',
    },
    missingExecutable: {
      id: 'unit.startYtDlpProcess.missingExecutable',
      title: 'exposes the OS error when the executable is missing',
      condition: 'The executable path is absent from an empty temporary directory.',
      expectedResult: 'The returned child emits ENOENT and then closes.',
    },
  },
} as const satisfies CaseSuite
