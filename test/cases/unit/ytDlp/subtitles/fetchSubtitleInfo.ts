import type { CaseSuite } from '#test/cases/types'

/** 字幕一覧取得の引数，終了状態の検証，中止と終了確認の扱い． */
export const fetchSubtitleInfoSuite = {
  testFile: 'test/unit/ytDlp/subtitles/fetchSubtitleInfo.test.ts',
  cases: {
    list: {
      id: 'unit.fetchSubtitleInfo.list',
      title: 'requests both subtitle categories and returns validated empty lists',
      condition:
        'The process exits successfully with a JSON document for the requested video and a warning.',
      expectedResult:
        'Requests the video once in simulation mode with bounded output and the request signal. Returns the parsed lists and the cleanup promise.',
    },
    abnormalExit: {
      id: 'unit.fetchSubtitleInfo.abnormalExit',
      title: 'rejects an unsuccessful process even when its output contains valid JSON',
      condition: 'The process produces subtitle information before it ends.',
      expectedResult:
        'Reports the exit code, exit signal and diagnostic output, independently of confirmed closure.',
      patterns: {
        code: { label: 'nonzero exit', condition: 'The process exits with code seven.' },
        signal: {
          label: 'termination signal',
          condition: 'The process ends after a termination signal.',
        },
      },
    },
    wrongVideo: {
      id: 'unit.fetchSubtitleInfo.wrongVideo',
      title: 'rejects information about another video',
      condition: 'The process exits successfully with valid JSON for another video ID.',
      expectedResult: 'The result rejects with the ID mismatch from the parser.',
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
