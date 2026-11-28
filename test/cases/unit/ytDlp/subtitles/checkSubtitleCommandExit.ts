import type { CaseSuite } from '#test/cases/types'

/** Check exit classification and diagnostics for subtitle listing and download commands. */
export const checkSubtitleCommandExitSuite = {
  testFile: 'test/unit/ytDlp/subtitles/checkSubtitleCommandExit.test.ts',
  cases: {
    success: {
      id: 'unit.checkSubtitleCommandExit.success',
      title: 'accepts a normal exit even with diagnostic output',
      condition: 'The command writes to stderr and exits with code zero and no signal.',
      expectedResult: 'Returns a success with undefined data.',
      patterns: {
        list: { label: 'subtitle list', condition: 'The command requested the subtitle list.' },
        download: { label: 'subtitle download', condition: 'The command downloaded subtitles.' },
      },
    },
    failure: {
      id: 'unit.checkSubtitleCommandExit.failure',
      title: 'classifies an abnormal exit for the subtitle command that ran',
      condition: 'The command emits output and reports an unsuccessful or incomplete exit status.',
      expectedResult:
        'Returns error 3102 for the list or 3111 for the download with empty parameters. The cause contains only the exit code, signal and stderr. The public message omits stderr.',
      patterns: {
        listCode: { label: 'list exit code', condition: 'The list command exits with code seven.' },
        listSignal: { label: 'list signal', condition: 'A signal terminates the list command.' },
        downloadCode: {
          label: 'download exit code',
          condition: 'The download command exits with code two.',
        },
        downloadSignal: {
          label: 'download signal',
          condition: 'A signal terminates the download command.',
        },
        missingStatus: {
          label: 'missing exit status',
          condition: 'The list command reports neither an exit code nor a signal.',
        },
        zeroWithSignal: {
          label: 'zero code with signal',
          condition: 'The download command reports both code zero and a signal.',
        },
      },
    },
  },
} as const satisfies CaseSuite
