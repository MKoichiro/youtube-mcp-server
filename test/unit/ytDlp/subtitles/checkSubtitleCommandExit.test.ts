import { describe, expect, it } from 'vitest'

import { AppError } from '#src/errors/index'
import { checkSubtitleCommandExit } from '#src/ytDlp/subtitles/checkSubtitleCommandExit'
import { caseRows } from '#test/cases/helpers'
import { checkSubtitleCommandExitSuite } from '#test/cases/unit/ytDlp/subtitles/checkSubtitleCommandExit'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = checkSubtitleCommandExitSuite.cases
const stdout = 'raw command output'
const stderr = 'raw diagnostic output'

describe('checkSubtitleCommandExit', () => {
  it.each(caseRows(cases.success, { list: 'list', download: 'download' } as const))(
    '$name',
    ({ data: stage }) => {
      const result = checkSubtitleCommandExit(stage, {
        exitCode: 0,
        exitSignal: null,
        stdout,
        stderr,
      })
      expect(result).toStrictEqual({ ok: true, data: undefined })
    },
  )

  it.each(
    caseRows(cases.failure, {
      listCode: { stage: 'list', exitCode: 7, exitSignal: null },
      listSignal: { stage: 'list', exitCode: null, exitSignal: 'SIGTERM' },
      downloadCode: { stage: 'download', exitCode: 2, exitSignal: null },
      downloadSignal: { stage: 'download', exitCode: null, exitSignal: 'SIGINT' },
      missingStatus: { stage: 'list', exitCode: null, exitSignal: null },
      zeroWithSignal: { stage: 'download', exitCode: 0, exitSignal: 'SIGTERM' },
    } as const),
  )('$name', ({ data: { stage, exitCode, exitSignal } }) => {
    const result = checkSubtitleCommandExit(stage, { exitCode, exitSignal, stdout, stderr })
    const error = expectFailureResult(result)
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(
      stage === 'list' ? 'TRANSCRIPT_LIST_FAILED' : 'TRANSCRIPT_DOWNLOAD_FAILED',
    )
    expect(error.code).toBe(stage === 'list' ? 3102 : 3111)
    expect(error.params).toStrictEqual({})
    expect(error.cause).toStrictEqual({ exitCode, exitSignal, stderr })
    expect(error.message).not.toContain(stderr)
  })
})
