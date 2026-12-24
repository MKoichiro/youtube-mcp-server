import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ZodError } from 'zod'

import { AppError } from '#src/errors/index'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchSubtitleInfoSuite } from '#test/cases/unit/ytDlp/subtitles/fetchSubtitleInfo'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/ytDlp/process/runYtDlp', () => ({ runYtDlp: vi.fn() }))

const cases = fetchSubtitleInfoSuite.cases
const binaryPath = '/cache/yt-dlp'
const videoId = '12345678901'
const closed = Promise.resolve({ status: 'closed' as const })
const success = {
  exitCode: 0,
  exitSignal: null,
  stdout: JSON.stringify({
    id: videoId,
    subtitles: {},
    automatic_captions: {},
    title: 'Video title',
  }),
  stderr: 'warning',
}

/**
 * Exercise a malformed subtitle listing.
 *
 * @param stdout - Raw standard output from the listing command.
 * @returns Resolves to the checked subtitle list error.
 * @throws Rejects if the result or cleanup handle differs from the expectation.
 */
const expectInvalidList = async (stdout: string) => {
  vi.mocked(runYtDlp).mockReturnValue({
    result: Promise.resolve({ ...success, stdout }),
    cleanup: closed,
  })
  const request = fetchSubtitleInfo(binaryPath, videoId, new AbortController().signal)
  const error = expectFailureResult(await request.result)
  expect(error).toBeInstanceOf(AppError)
  expect(error.name).toBe('TRANSCRIPT_LIST_INVALID')
  expect(error.code).toBe(3103)
  expect(error.params).toStrictEqual({})
  expect(request.cleanup).toBe(closed)
  return error
}

beforeEach(() => {
  vi.mocked(runYtDlp).mockReset()
})

describe('fetchSubtitleInfo', () => {
  it(caseTitle(cases.list), async () => {
    vi.mocked(runYtDlp).mockReturnValue({ result: Promise.resolve(success), cleanup: closed })
    const signal = new AbortController().signal
    const request = fetchSubtitleInfo(binaryPath, videoId, signal)
    await expect(request.result).resolves.toStrictEqual({
      ok: true,
      data: { info: { id: videoId, subtitles: {}, automatic_captions: {} }, gaps: 'none' },
    })
    expect(request.cleanup).toBe(closed)
    expect(runYtDlp).toHaveBeenCalledExactlyOnceWith(
      binaryPath,
      [
        '--simulate',
        '--dump-single-json',
        '--write-subs',
        '--write-auto-subs',
        '--extractor-args',
        'youtube:skip=translated_subs,hls',
        'https://www.youtube.com/watch?v=12345678901',
      ],
      { stdoutBytes: 16 * 1024 * 1024, stderrBytes: 1024 * 1024 },
      signal,
    )
  })

  it(caseTitle(cases.gaps), async () => {
    const info = { id: videoId, subtitles: { en: [{ ext: 'vtt' }] }, automatic_captions: {} }
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.resolve({
        ...success,
        stdout: JSON.stringify(info),
        stderr:
          'WARNING: [youtube] There are missing subtitles languages because a PO token was not provided. Subtitles for these languages are missing: ja.\nprivate diagnostics',
      }),
      cleanup: closed,
    })
    const request = fetchSubtitleInfo(binaryPath, videoId, new AbortController().signal)
    await expect(request.result).resolves.toStrictEqual({
      ok: true,
      data: { info, gaps: 'manual' },
    })
    expect(request.cleanup).toBe(closed)
  })

  it.each(
    caseRows(cases.abnormalExit, {
      code: { exitCode: 7, exitSignal: null, stdout: success.stdout },
      signal: { exitCode: null, exitSignal: 'SIGTERM', stdout: success.stdout },
      invalidOutput: { exitCode: 1, exitSignal: null, stdout: '{' },
    } as const),
  )('$name', async ({ data }) => {
    const { exitCode, exitSignal } = data
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.resolve({ ...success, ...data, stderr: 'diagnostic' }),
      cleanup: closed,
    })
    const request = fetchSubtitleInfo(binaryPath, videoId, new AbortController().signal)
    const error = expectFailureResult(await request.result)
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe('TRANSCRIPT_LIST_FAILED')
    expect(error.code).toBe(3102)
    expect(error.params).toStrictEqual({})
    expect(error.cause).toStrictEqual({ exitCode, exitSignal, stderr: 'diagnostic' })
    await expect(request.cleanup).resolves.toEqual({ status: 'closed' })
  })

  it.each(
    caseRows(cases.invalidOutput, {
      syntax: { stdout: '{', causeType: SyntaxError },
      schema: { stdout: JSON.stringify({ id: videoId, subtitles: null }), causeType: ZodError },
    }),
  )('$name', async ({ data: { stdout, causeType } }) => {
    const error = await expectInvalidList(stdout)
    expect(error.cause).toBeInstanceOf(causeType)
  })

  it(caseTitle(cases.wrongVideo), async () => {
    const error = await expectInvalidList(JSON.stringify({ id: 'abcdefghijk' }))
    expect(Object.hasOwn(error, 'cause')).toBe(false)
  })

  it(caseTitle(cases.startFailure), () => {
    const error = new Error('could not start')
    vi.mocked(runYtDlp).mockImplementation(() => {
      throw error
    })
    expect(() => fetchSubtitleInfo(binaryPath, videoId, new AbortController().signal)).toThrow(
      error,
    )
  })

  it(caseTitle(cases.readFailure), async () => {
    const cause = new RangeError('stdout limit exceeded')
    type Cleanup = Awaited<ReturnType<typeof runYtDlp>['cleanup']>
    let finishCleanup!: (status: Cleanup) => void
    const cleanup = new Promise<Cleanup>((resolve) => {
      finishCleanup = resolve
    })
    vi.mocked(runYtDlp).mockReturnValue({ result: Promise.reject(cause), cleanup })
    const request = fetchSubtitleInfo(binaryPath, videoId, new AbortController().signal)
    await expect(request.result).rejects.toBe(cause)
    const stopFailure = { status: 'unconfirmed' as const, cause: new Error('stop timed out') }
    finishCleanup(stopFailure)
    await expect(request.cleanup).resolves.toBe(stopFailure)
  })

  it(caseTitle(cases.abort), async () => {
    const controller = new AbortController()
    const cause = new Error('request cancelled')
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.reject(new Error('read failed')),
      cleanup: closed,
    })
    const request = fetchSubtitleInfo(binaryPath, videoId, controller.signal)
    controller.abort(cause)
    await expect(request.result).rejects.toBe(cause)
  })
})
