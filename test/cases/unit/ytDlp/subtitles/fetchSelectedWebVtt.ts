import type { CaseSuite } from '#test/cases/types'

/** Cover downloading the selected subtitle, validating the result and cleaning up its temporary directory. */
export const fetchSelectedWebVttSuite = {
  testFile: 'test/unit/ytDlp/subtitles/fetchSelectedWebVtt.test.ts',
  cases: {
    selected: {
      id: 'unit.fetchSelectedWebVtt.selected',
      title: 'downloads the chosen format with the correct subtitle category',
      condition:
        'The video contains both manual and automatic subtitles. Its headers and each format may differ.',
      expectedResult:
        'Passes only the selected format under a fixed tag, preserves the download settings, returns the complete UTF-8 text in a successful result, and removes the directory.',
      patterns: {
        manual: {
          label: 'manual subtitle',
          condition:
            'The manual candidate contains two formats with different URLs and the last format overrides video headers.',
        },
        automatic: {
          label: 'automatic subtitle',
          condition: 'The automatic format contains no headers of its own.',
        },
      },
    },
    noFormat: {
      id: 'unit.fetchSelectedWebVtt.noFormat',
      title: 'rejects a candidate without a usable WebVTT format',
      condition: 'The candidate cannot supply a WebVTT URL.',
      expectedResult:
        'Rejects before creating a directory or starting a process and confirms cleanup.',
      patterns: {
        empty: { label: 'empty formats', condition: 'The candidate has no formats.' },
        extension: {
          label: 'other extension',
          condition: 'The format has a URL but is not WebVTT.',
        },
        missingUrl: { label: 'missing URL', condition: 'The WebVTT format has no URL.' },
      },
    },
    writeFailure: {
      id: 'unit.fetchSelectedWebVtt.writeFailure',
      title: 'cleans up after the information file cannot be written',
      condition: 'The directory was created but writing the input file fails.',
      expectedResult: 'Preserves the write error, skips the process, and removes the directory.',
    },
    abnormalExit: {
      id: 'unit.fetchSelectedWebVtt.abnormalExit',
      title: 'returns a download failure when the subtitle command exits unsuccessfully',
      condition: 'The command exits unsuccessfully before process cleanup confirms closure.',
      expectedResult:
        'Returns error 3111 with the exit code, signal, and standard error in its cause. Skips the file read and removes the directory after closure is confirmed.',
      patterns: {
        code: { label: 'nonzero exit', condition: 'The process exits with code two.' },
        signal: { label: 'termination signal', condition: 'The process terminates on a signal.' },
      },
    },
    signature: {
      id: 'unit.fetchSelectedWebVtt.signature',
      title: 'returns a failure for output without a valid WebVTT signature',
      condition: 'The process exits successfully and the local file can be read.',
      expectedResult: 'Returns error 3114 with empty parameters and removes the directory.',
      patterns: {
        html: { label: 'HTML response', condition: 'The response starts with an HTML tag.' },
        prefix: {
          label: 'invalid separator',
          condition: 'The WebVTT signature is immediately followed by punctuation.',
        },
      },
    },
    missingOutput: {
      id: 'unit.fetchSelectedWebVtt.missingOutput',
      title: 'reports a missing subtitle file after a successful process exit',
      condition: 'The subtitle file is missing when the read stream opens.',
      expectedResult: 'Propagates the file error and removes the directory.',
    },
    size: {
      id: 'unit.fetchSelectedWebVtt.size',
      title: 'applies the byte limit when reading the downloaded subtitle',
      condition: 'The subtitle starts with a valid signature.',
      expectedResult:
        'Returns the text at the limit or error 3113 with the byte limit for larger input. Removes the directory in both cases.',
      patterns: {
        exact: { label: 'exactly at the limit', condition: 'The file contains exactly 64 MiB.' },
        over: {
          label: 'one byte over the limit',
          condition: 'The file contains one byte more than 64 MiB.',
        },
      },
    },
    preAbort: {
      id: 'unit.fetchSelectedWebVtt.preAbort',
      title: 'throws synchronously for a request already cancelled',
      condition: 'The request signal is already aborted.',
      expectedResult:
        'Throws the request reason before creating a directory or starting the process.',
    },
    abort: {
      id: 'unit.fetchSelectedWebVtt.abort',
      title: 'preserves the request reason during a failed download',
      condition: 'The request is cancelled while the process reports a separate output error.',
      expectedResult:
        'Propagates the cancellation reason, skips reading the subtitle, and removes the directory after closure.',
    },
    closure: {
      id: 'unit.fetchSelectedWebVtt.closure',
      title: 'waits for process closure before touching the directory',
      condition: 'The download fails while process cleanup is still pending.',
      expectedResult:
        'Reports the download error immediately. Removes the directory only on confirmed closure and reports its path and the cause otherwise.',
      patterns: {
        confirmed: {
          label: 'confirmed closure',
          condition: 'The process eventually confirms closure.',
        },
        uncertain: {
          label: 'unconfirmed closure',
          condition: 'The process fails to confirm closure.',
        },
      },
    },
    removeFailure: {
      id: 'unit.fetchSelectedWebVtt.removeFailure',
      title: 'reports a removal error independently of the subtitle text',
      condition: 'The download succeeds but removing the temporary directory fails.',
      expectedResult:
        'Returns the UTF-8 subtitle in a successful result and reports the cleanup error and directory.',
    },
  },
} as const satisfies CaseSuite
