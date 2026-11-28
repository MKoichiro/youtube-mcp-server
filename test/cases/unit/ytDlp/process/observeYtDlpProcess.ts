import type { CaseSuite } from '#test/cases/types'

/** Cover monitoring the output and termination of a spawned process. */
export const observeYtDlpProcessSuite = {
  testFile: 'test/unit/ytDlp/process/observeYtDlpProcess.test.ts',
  cases: {
    split: {
      id: 'unit.observeYtDlpProcess.split',
      title: 'decodes complete UTF-8 characters at the exact byte limits',
      condition:
        'A multibyte character is split across stdout chunks. Both outputs fill their independent limits.',
      expectedResult: 'Returns both strings intact, the numeric exit code and no signal.',
    },
    signal: {
      id: 'unit.observeYtDlpProcess.signal',
      title: 'reports signal termination with empty output',
      condition: 'An empty process is closed with SIGTERM and both byte limits are zero.',
      expectedResult: 'Returns empty strings, a null exit code and SIGTERM.',
    },
    earlyFailure: {
      id: 'unit.observeYtDlpProcess.earlyFailure',
      title: 'reports output overflow before the process closes',
      condition: 'One output exceeds its own byte limit by one byte.',
      expectedResult:
        'The result rejects with a YtDlpOutputLimitError naming the stream and its byte limit before close resolves.',
      patterns: {
        stdout: { label: 'stdout', condition: 'Standard output exceeds its limit.' },
        stderr: { label: 'stderr', condition: 'Standard error exceeds its limit.' },
      },
    },
    readError: {
      id: 'unit.observeYtDlpProcess.readError',
      title: 'preserves a stream read error',
      condition:
        'The stderr stream fails with a RangeError whose message matches an output limit error.',
      expectedResult:
        'The result rejects with that error while the close status remains available.',
    },
    invalid: {
      id: 'unit.observeYtDlpProcess.invalid',
      title: 'rejects invalid byte limits',
      condition: 'The streams are empty and one byte limit is invalid.',
      expectedResult: 'Rejects with a plain RangeError naming the invalid limit.',
      patterns: {
        negative: { label: 'negative', condition: 'The stdout limit is negative.' },
        fraction: { label: 'fraction', condition: 'The stderr limit is fractional.' },
        unsafe: {
          label: 'unsafe integer',
          condition: 'The stdout limit is outside the safe integer range.',
        },
      },
    },
    processError: {
      id: 'unit.observeYtDlpProcess.processError',
      title: 'captures a process error immediately and reports the first error',
      condition: 'The child emits two errors immediately after observation begins, then closes.',
      expectedResult: 'The close status and rejected result retain the first error.',
    },
    output: {
      id: 'unit.observeYtDlpProcess.output',
      title: 'drains stdout and stderr while the process runs',
      condition:
        'A local Node.js process writes a large diagnostic before it writes stdout and exits with code 7.',
      expectedResult:
        'Both streams are drained and the exit code and separate outputs are preserved.',
    },
    missing: {
      id: 'unit.observeYtDlpProcess.missing',
      title: 'connects observation to the startup error of a real child',
      condition:
        'The actual launcher is given a missing executable and observation starts immediately.',
      expectedResult:
        'The result rejects with ENOENT and the close status retains that same error.',
    },
  },
} as const satisfies CaseSuite
