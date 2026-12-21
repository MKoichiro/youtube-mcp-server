// cspell:words WEBVTT
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'

import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import type {
  SubtitleCandidate,
  SubtitleInfo,
} from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchSelectedWebVttSuite } from '#test/cases/unit/ytDlp/subtitles/fetchSelectedWebVtt'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const { openSubtitle } = vi.hoisted(() => ({ openSubtitle: vi.fn<() => Readable>() }))
vi.mock('node:fs', () => ({ createReadStream: openSubtitle }))
vi.mock('node:fs/promises', () => ({ mkdtemp: vi.fn(), rm: vi.fn(), writeFile: vi.fn() }))
vi.mock('#src/ytDlp/process/runYtDlp', () => ({ runYtDlp: vi.fn() }))

const cases = fetchSelectedWebVttSuite.cases
const binaryPath = '/cache/yt-dlp'
const directory = join(tmpdir(), 'subtitle-test')
const infoPath = join(directory, 'source.json')
const maxBytes = 64 * 1024 * 1024
const text = '\uFEFFWEBVTT\r\n\r\n00:00:00.000 --> 00:00:01.000\r\n字幕 🎵\r\n'
const first = { ext: 'vtt', url: 'https://example.test/first' }
const last = {
  ext: 'vtt',
  url: 'https://example.test/last',
  protocol: 'https',
  http_headers: { 'Accept-Language': 'ja' },
  impersonate: ['chrome'],
}
const automatic = { ext: 'vtt', url: 'https://example.test/automatic' }
const info: SubtitleInfo = {
  id: '12345678901',
  http_headers: { 'Accept-Language': 'en' },
  subtitles: { ja: [first, last] },
  automatic_captions: { en: [automatic] },
}
const manual: SubtitleCandidate = {
  subtitleType: 'manual',
  tag: 'ja',
  language: 'ja',
  vttFormatCount: 2,
  vttFormats: [first, last],
  download: { status: 'candidate', unavailableReason: null },
}
/**
 * Request the subtitle fixture selected by the test.
 *
 * @param candidate - Candidate to download. Defaults to the manual track.
 * @param signal - Signal for the request. Defaults to a fresh signal.
 * @returns The operation's separate subtitle result and cleanup promises.
 */
const fetchSelected = (candidate = manual, signal = new AbortController().signal) =>
  fetchSelectedWebVtt(binaryPath, info, candidate, signal)
const success = { exitCode: 0, exitSignal: null, stdout: '', stderr: '' }
const closed = { status: 'closed' as const }

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(mkdtemp).mockResolvedValue(directory)
  vi.mocked(runYtDlp).mockReturnValue({
    result: Promise.resolve(success),
    cleanup: Promise.resolve(closed),
  })
  openSubtitle.mockImplementation(() => Readable.from([Buffer.from(text)]))
})

describe('fetchSelectedWebVtt', () => {
  it.each(
    caseRows(cases.selected, {
      manual: { candidate: manual, group: 'subtitles', flag: '--write-subs', format: last },
      automatic: {
        candidate: {
          subtitleType: 'automatic',
          tag: 'en',
          language: 'en',
          vttFormatCount: 1,
          vttFormats: [automatic],
          download: { status: 'candidate', unavailableReason: null },
        },
        group: 'automatic_captions',
        flag: '--write-auto-subs',
        format: automatic,
      },
    } as const),
  )('$name', async ({ data }) => {
    const { signal } = new AbortController()
    const request = fetchSelected(data.candidate, signal)
    await expect(request.result).resolves.toStrictEqual({ ok: true, data: text })
    expect(mkdtemp).toHaveBeenCalledExactlyOnceWith(join(tmpdir(), 'youtube-mcp-subtitle-'))
    const written = vi.mocked(writeFile).mock.calls[0]
    expect(writeFile).toHaveBeenCalledExactlyOnceWith(infoPath, expect.any(String), {
      flag: 'wx',
      mode: 0o600,
      signal,
    })
    expect(JSON.parse(written?.[1] as string)).toStrictEqual({
      id: info.id,
      title: info.id,
      extractor: 'youtube',
      extractor_key: 'Youtube',
      http_headers: info.http_headers,
      [data.group]: { selected: [data.format] },
    })
    expect(runYtDlp).toHaveBeenCalledExactlyOnceWith(
      binaryPath,
      [
        '--load-info-json',
        infoPath,
        '--ignore-no-formats-error',
        data.flag,
        '--sub-langs',
        'selected',
        '--sub-format',
        'vtt',
        '--paths',
        directory,
        '--output',
        'subtitle.%(ext)s',
        '--no-progress',
        '--abort-on-unavailable-fragments',
        '--fragment-retries',
        '1',
        '--retry-sleep',
        'fragment:1',
      ],
      { stdoutBytes: 1024 * 1024, stderrBytes: 1024 * 1024 },
      signal,
    )
    expect(openSubtitle).toHaveBeenCalledExactlyOnceWith(join(directory, 'subtitle.selected.vtt'), {
      start: 0,
      end: maxBytes,
      signal,
    })
    await expect(request.cleanup).resolves.toEqual(closed)
    expect(rm).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true, force: true })
  })

  it.each(
    caseRows(cases.noFormat, {
      empty: [],
      extension: [{ ext: 'srt', url: first.url }],
      missingUrl: [{ ext: 'vtt' }],
    }),
  )('$name', async ({ data }) => {
    const request = fetchSelected({ ...manual, vttFormats: data })
    await expect(request.result).rejects.toThrow('No WebVTT format')
    await expect(request.cleanup).resolves.toEqual(closed)
    expect(mkdtemp).not.toHaveBeenCalled()
    expect(runYtDlp).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.writeFailure), async () => {
    const error = new Error('write failed')
    vi.mocked(writeFile).mockRejectedValue(error)
    const request = fetchSelected()
    await expect(request.result).rejects.toBe(error)
    await expect(request.cleanup).resolves.toEqual(closed)
    expect(runYtDlp).not.toHaveBeenCalled()
    expect(rm).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true, force: true })
  })

  it.each(
    caseRows(cases.abnormalExit, {
      code: { exitCode: 2, exitSignal: null },
      signal: { exitCode: null, exitSignal: 'SIGTERM' },
    } as const),
  )('$name', async ({ data }) => {
    const diagnostics = { ...data, stderr: 'download failed' }
    let finish!: (state: typeof closed) => void
    const cleanup = new Promise<typeof closed>((resolve) => {
      finish = resolve
    })
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.resolve({ ...success, ...diagnostics }),
      cleanup,
    })
    const request = fetchSelected()
    const error = expectFailureResult(await request.result)
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe('TRANSCRIPT_DOWNLOAD_FAILED')
    expect(error.code).toBe(3111)
    expect(error.params).toStrictEqual({})
    expect(error.cause).toStrictEqual(diagnostics)
    expect(openSubtitle).not.toHaveBeenCalled()
    expect(rm).not.toHaveBeenCalled()
    finish(closed)
    await expect(request.cleanup).resolves.toEqual(closed)
    expect(rm).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true, force: true })
  })

  it.each(caseRows(cases.signature, { html: '<html>', prefix: 'WEBVTT!' }))(
    '$name',
    async ({ data }) => {
      openSubtitle.mockImplementation(() => Readable.from([Buffer.from(data)]))
      const request = fetchSelected()
      const error = expectFailureResult(await request.result)
      expect(error).toBeInstanceOf(AppError)
      expect(error.name).toBe('TRANSCRIPT_WEBVTT_INVALID')
      expect(error.code).toBe(3114)
      expect(error.params).toStrictEqual({})
      await expect(request.cleanup).resolves.toEqual(closed)
      expect(rm).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true, force: true })
    },
  )

  it(caseTitle(cases.missingOutput), async () => {
    const error = Object.assign(new Error('missing output file'), { code: 'ENOENT' })
    openSubtitle.mockImplementation(
      () =>
        new Readable({
          /**
           * Fail the subtitle input stream when its consumer first reads.
           *
           * @returns No value. Destroys the stream with the fixture error.
           */
          read() {
            this.destroy(error)
          },
        }),
    )
    const request = fetchSelected()
    await expect(request.result).rejects.toBe(error)
    await expect(request.cleanup).resolves.toEqual(closed)
    expect(rm).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.size, { exact: 0, over: 1 }))(
    '$name',
    { timeout: 15_000 },
    async ({ data: excess }) => {
      const bytes = Buffer.alloc(maxBytes + excess, ' ')
      bytes.write('WEBVTT')
      openSubtitle.mockImplementation(() => Readable.from([bytes]))
      const request = fetchSelected()
      if (excess === 0) {
        const result = await request.result
        assert(result.ok)
        expect(result.data).toHaveLength(maxBytes)
      } else {
        const error = expectFailureResult(await request.result)
        expect(error).toBeInstanceOf(AppError)
        expect(error.name).toBe('TRANSCRIPT_WEBVTT_TOO_LARGE')
        expect(error.code).toBe(3113)
        expect(error.params).toStrictEqual({ limitBytes: maxBytes })
      }
      await expect(request.cleanup).resolves.toEqual(closed)
      expect(rm).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true, force: true })
    },
  )

  it(caseTitle(cases.preAbort), () => {
    const reason = new Error('request cancelled')
    expect(() => fetchSelected(manual, AbortSignal.abort(reason))).toThrow(reason)
    expect(mkdtemp).not.toHaveBeenCalled()
    expect(runYtDlp).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.abort), async () => {
    const controller = new AbortController()
    const reason = new Error('request cancelled')
    vi.mocked(runYtDlp).mockImplementation(() => {
      controller.abort(reason)
      return {
        result: Promise.reject(new Error('stdout closed')),
        cleanup: Promise.resolve(closed),
      }
    })
    const request = fetchSelected(manual, controller.signal)
    await expect(request.result).rejects.toBe(reason)
    await expect(request.cleanup).resolves.toEqual(closed)
    expect(openSubtitle).not.toHaveBeenCalled()
    expect(rm).toHaveBeenCalledOnce()
  })

  it.each(caseRows(cases.closure, { confirmed: 'closed', uncertain: 'unconfirmed' } as const))(
    '$name',
    async ({ data }) => {
      type Closure = Awaited<ReturnType<typeof runYtDlp>['cleanup']>
      let finish!: (state: Closure) => void
      const cleanup = new Promise<Closure>((resolve) => {
        finish = resolve
      })
      const failure = new Error('stream failed')
      vi.mocked(runYtDlp).mockImplementation(() => ({ result: Promise.reject(failure), cleanup }))
      const request = fetchSelected()
      await expect(request.result).rejects.toBe(failure)
      expect(rm).not.toHaveBeenCalled()
      if (data === 'closed') {
        finish(closed)
        await expect(request.cleanup).resolves.toEqual(closed)
        expect(rm).toHaveBeenCalledExactlyOnceWith(directory, { recursive: true, force: true })
      } else {
        const cause = new Error('could not confirm closure')
        finish({ status: 'unconfirmed', cause })
        await expect(request.cleanup).resolves.toStrictEqual({
          status: 'unconfirmed',
          cause,
          directory,
        })
        expect(rm).not.toHaveBeenCalled()
      }
    },
  )

  it(caseTitle(cases.removeFailure), async () => {
    const cause = new Error('removal failed')
    vi.mocked(rm).mockRejectedValue(cause)
    const request = fetchSelected()
    await expect(request.result).resolves.toStrictEqual({ ok: true, data: text })
    await expect(request.cleanup).resolves.toStrictEqual({
      status: 'unconfirmed',
      cause,
      directory,
    })
    expect(rm).toHaveBeenCalledOnce()
  })
})
