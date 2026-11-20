import { beforeEach, describe, expect, it, vi } from 'vitest'

import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchSubtitleInfoSuite } from '#test/cases/unit/ytDlp/subtitles/fetchSubtitleInfo'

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

beforeEach(() => {
  vi.mocked(runYtDlp).mockReset()
})

describe('fetchSubtitleInfo', () => {
  it(caseTitle(cases.list), async () => {
    vi.mocked(runYtDlp).mockReturnValue({ result: Promise.resolve(success), cleanup: closed })
    const signal = new AbortController().signal
    const request = fetchSubtitleInfo(binaryPath, videoId, signal)
    await expect(request.result).resolves.toStrictEqual({
      id: videoId,
      subtitles: {},
      automatic_captions: {},
    })
    expect(request.cleanup).toBe(closed)
    expect(runYtDlp).toHaveBeenCalledExactlyOnceWith(
      binaryPath,
      [
        '--simulate',
        '--dump-single-json',
        '--write-subs',
        '--write-auto-subs',
        'https://www.youtube.com/watch?v=12345678901',
      ],
      { stdoutBytes: 16 * 1024 * 1024, stderrBytes: 1024 * 1024 },
      signal,
    )
  })

  it.each(
    caseRows(cases.abnormalExit, {
      code: { exitCode: 7, exitSignal: null },
      signal: { exitCode: null, exitSignal: 'SIGTERM' },
    } as const),
  )('$name', async ({ data }) => {
    // 有効な字幕一覧が標準出力に残っていても，失敗したプロセスの結果を返さない．
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.resolve({ ...success, ...data, stderr: 'diagnostic' }),
      cleanup: closed,
    })
    const request = fetchSubtitleInfo(binaryPath, videoId, new AbortController().signal)
    await expect(request.result).rejects.toMatchObject({
      message: 'yt-dlp failed to retrieve subtitle information',
      cause: { ...data, stderr: 'diagnostic' },
    })
    await expect(request.cleanup).resolves.toEqual({ status: 'closed' })
  })

  it(caseTitle(cases.wrongVideo), async () => {
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.resolve({ ...success, stdout: JSON.stringify({ id: 'abcdefghijk' }) }),
      cleanup: closed,
    })
    const request = fetchSubtitleInfo(binaryPath, videoId, new AbortController().signal)
    await expect(request.result).rejects.toThrow('Unexpected video ID')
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
