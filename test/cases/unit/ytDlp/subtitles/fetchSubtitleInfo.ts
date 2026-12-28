import type { CaseSuite } from '#test/cases/types'

/** Check subtitle listing arguments, exit status, cancellation and termination confirmation. */
export const fetchSubtitleInfoSuite = {
  testFile: 'test/unit/ytDlp/subtitles/fetchSubtitleInfo.test.ts',
  cases: {
    list: {
      id: 'unit.fetchSubtitleInfo.list',
      title: 'requests both subtitle categories and returns validated empty lists',
      condition:
        'The process exits successfully with a JSON document for the requested video and a warning.',
      expectedResult:
        'Requests the video once in simulation mode skipping translated subtitles and HLS, with bounded output and the request signal. Returns the validated lists with no gap and preserves the cleanup promise.',
    },
    gaps: {
      id: 'unit.fetchSubtitleInfo.gaps',
      title: 'returns validated metadata alongside the final warning classification',
      condition:
        'A successful command lists a manual tag but also warns that other manual languages are missing.',
      expectedResult:
        'Preserves both dictionaries and the manual gap without returning raw diagnostics or delaying cleanup.',
    },
    abnormalExit: {
      id: 'unit.fetchSubtitleInfo.abnormalExit',
      title: 'returns a list failure when the subtitle command exits unsuccessfully',
      condition: 'The command produces output and ends with an exit error or a signal.',
      expectedResult:
        'Returns error 3102 with the exit code, exit signal and standard error in its cause. Cleanup still reports confirmed closure.',
      patterns: {
        code: { label: 'nonzero exit', condition: 'Valid JSON is present at exit code seven.' },
        signal: {
          label: 'termination signal',
          condition: 'The process produces valid JSON before a termination signal.',
        },
        invalidOutput: {
          label: 'incomplete JSON',
          condition: 'The process exits with code one after writing an incomplete JSON document.',
        },
      },
    },
    invalidOutput: {
      id: 'unit.fetchSubtitleInfo.invalidOutput',
      title: 'returns an invalid list failure after a successful command with invalid output',
      condition: 'The command exits successfully.',
      expectedResult:
        'Returns error 3103 with empty parameters and the parser error as its cause. Preserves the process cleanup promise.',
      patterns: {
        syntax: { label: 'invalid JSON', condition: 'The JSON document is incomplete.' },
        schema: { label: 'invalid list', condition: 'The manual subtitle list is null.' },
      },
    },
    wrongVideo: {
      id: 'unit.fetchSubtitleInfo.wrongVideo',
      title: 'returns an invalid list failure for another video',
      condition: 'The process exits successfully with valid JSON for another video ID.',
      expectedResult:
        'Returns error 3103 with empty parameters and no cause. Preserves the process cleanup promise.',
    },
    startFailure: {
      id: 'unit.fetchSubtitleInfo.startFailure',
      title: 'reports failure before the request starts',
      condition: 'Starting the process throws synchronously.',
      expectedResult: 'The caller receives a synchronous error.',
    },
    readFailure: {
      id: 'unit.fetchSubtitleInfo.readFailure',
      title: 'returns the output error before cleanup settles',
      condition: 'The process result rejects before closure can be confirmed.',
      expectedResult:
        'The result preserves the read error and cleanup independently reports the reason closure was unconfirmed.',
    },
    abort: {
      id: 'unit.fetchSubtitleInfo.abort',
      title: 'prioritizes the request reason while settling a failed read',
      condition:
        'The request is aborted after the process result rejects but before the subtitle result settles.',
      expectedResult: 'The result rejects with the exact request reason.',
    },
  },
} as const satisfies CaseSuite
