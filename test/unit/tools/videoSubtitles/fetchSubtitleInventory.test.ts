import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import { fetchSubtitleInventory } from '#src/tools/videoSubtitles/fetchSubtitleInventory'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { YtDlpOutputLimitError } from '#src/ytDlp/process/observeYtDlpProcess'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { collectSubtitleCandidates } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchSubtitleInventorySuite } from '#test/cases/unit/tools/videoSubtitles/fetchSubtitleInventory'
import { frenchAndEnglishSubtitles } from '#test/fixtures/subtitleInfo'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/logging/index', () => ({ logger: { debug: vi.fn(), warn: vi.fn() } }))
vi.mock('#src/ytDlp/binary/prepareBinary', () => ({ prepareBinary: vi.fn() }))
vi.mock('#src/ytDlp/process/runYtDlp', () => ({ runYtDlp: vi.fn() }))
vi.mock('#src/ytDlp/subtitles/collectSubtitleCandidates', { spy: true })
vi.mock('#src/ytDlp/subtitles/fetchSelectedWebVtt', () => ({ fetchSelectedWebVtt: vi.fn() }))
vi.mock('#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage', () => ({
  fetchDefaultAudioLanguage: vi.fn(),
}))

const cases = fetchSubtitleInventorySuite.cases
const binaryPath = '/cache/yt-dlp'
const id = YTF.VIDEO_ID.DEFAULT
const closed = { status: 'closed' as const }
const output = {
  exitCode: 0,
  exitSignal: null,
  stdout: JSON.stringify(frenchAndEnglishSubtitles),
  stderr: '',
}
const final =
  'WARNING: [youtube] There are missing subtitles languages because a PO token was not provided.'
const manual = 'Subtitles for these languages are missing: ja.'
const automatic = 'Automatic captions for 2 languages are missing.'
const empty = { candidates: [], unresolvedTags: [] }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(prepareBinary).mockResolvedValue(success(binaryPath))
  vi.mocked(runYtDlp).mockReturnValue({
    result: Promise.resolve(output),
    cleanup: Promise.resolve(closed),
  })
})

describe('fetchSubtitleInventory', () => {
  it(caseTitle(cases.inventory), async () => {
    const { signal } = new AbortController()
    const request = fetchSubtitleInventory(id, signal)
    const result = await request.result
    assert(result.ok)
    const { groups } = result.data
    expect(result.data).toStrictEqual({
      binaryPath,
      info: frenchAndEnglishSubtitles,
      groups,
      gaps: 'none',
    })
    expect(groups.manual?.candidates.map((item) => item.tag)).toStrictEqual(['fr'])
    expect(groups.automatic?.candidates.map((item) => item.tag)).toStrictEqual(['en-orig', 'en'])
    expect(prepareBinary).toHaveBeenCalledExactlyOnceWith(signal)
    expect(runYtDlp).toHaveBeenCalledExactlyOnceWith(
      binaryPath,
      expect.arrayContaining(['--simulate']),
      expect.any(Object),
      signal,
    )
    expect(collectSubtitleCandidates).toHaveBeenCalledOnce()
    expect(fetchDefaultAudioLanguage).not.toHaveBeenCalled()
    expect(fetchSelectedWebVtt).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toBe(closed)
  })

  it.each(
    caseRows(cases.incomplete, {
      manual: {
        fields: { automatic_captions: { ambiguous: [{ ext: 'vtt' }] } },
        stderr: `${final} ${automatic}`,
        gaps: 'automatic',
        groups: { manual: undefined, automatic: { candidates: [], unresolvedTags: ['ambiguous'] } },
      },
      automatic: {
        fields: { subtitles: { pending: [] } },
        stderr: `${final} ${manual}`,
        gaps: 'manual',
        groups: { manual: { candidates: [], unresolvedTags: ['pending'] }, automatic: undefined },
      },
      unknown: {
        fields: { subtitles: {}, automatic_captions: {} },
        stderr: final,
        gaps: 'unknown',
        groups: { manual: empty, automatic: empty },
      },
      both: {
        fields: { subtitles: {}, automatic_captions: {} },
        stderr: `${final} ${manual} ${automatic}`,
        gaps: 'both',
        groups: { manual: empty, automatic: empty },
      },
      empty: {
        fields: { subtitles: {}, automatic_captions: {} },
        stderr: '',
        gaps: 'none',
        groups: { manual: empty, automatic: empty },
      },
    }),
  )('$name', async ({ data }) => {
    const info = { id, live_status: 'post_live', ...data.fields }
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.resolve({ ...output, stdout: JSON.stringify(info), stderr: data.stderr }),
      cleanup: Promise.resolve(closed),
    })
    const request = fetchSubtitleInventory(id, new AbortController().signal)
    await expect(request.result).resolves.toStrictEqual(
      success({ binaryPath, info, gaps: data.gaps, groups: data.groups }),
    )
    expect(runYtDlp).toHaveBeenCalledOnce()
    expect(collectSubtitleCandidates).toHaveBeenCalledOnce()
    await expect(request.cleanup).resolves.toBe(closed)
  })

  it(caseTitle(cases.preparation), async () => {
    const failed = failure('TRANSCRIPT_PREPARATION_FAILED')
    vi.mocked(prepareBinary).mockResolvedValue(failed)
    const request = fetchSubtitleInventory(id, new AbortController().signal)
    await expect(request.result).resolves.toBe(failed)
    await expect(request.cleanup).resolves.toBeUndefined()
    expect(runYtDlp).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.stop, {
      exit: { fields: { exitCode: 1, stdout: '{' }, code: 3102, params: {} },
      wrongId: {
        fields: { stdout: JSON.stringify({ id: YTF.VIDEO_ID.MISSING }) },
        code: 3103,
        params: {},
      },
      conflict: {
        fields: { stdout: JSON.stringify({ id, live_status: 'not_live', is_live: true }) },
        code: 3104,
        params: {},
      },
      upcoming: {
        fields: { stdout: JSON.stringify({ id, live_status: 'is_upcoming' }) },
        code: 3105,
        params: { state: 'upcoming' },
      },
      live: {
        fields: { stdout: JSON.stringify({ id, is_live: true }) },
        code: 3105,
        params: { state: 'live' },
      },
    }),
  )('$name', async ({ data }) => {
    vi.mocked(runYtDlp).mockReturnValue({
      result: Promise.resolve({ ...output, ...data.fields, stderr: final }),
      cleanup: Promise.resolve(closed),
    })
    const request = fetchSubtitleInventory(id, new AbortController().signal)
    const error = expectFailureResult(await request.result)
    expect(error.code).toBe(data.code)
    expect(error.params).toStrictEqual(data.params)
    expect(collectSubtitleCandidates).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toBe(closed)
  })

  it(caseTitle(cases.overflow), async () => {
    const state = { status: 'unconfirmed' as const, cause: new Error('private diagnostic') }
    let finish!: (value: typeof state) => void
    const cleanup = new Promise<typeof state>((resolve) => {
      finish = resolve
    })
    vi.mocked(runYtDlp).mockImplementation(() => ({
      result: Promise.reject(new YtDlpOutputLimitError('stderr', 1024)),
      cleanup,
    }))
    const request = fetchSubtitleInventory(id, new AbortController().signal)
    const error = expectFailureResult(await request.result)
    expect(error.code).toBe(3112)
    expect(error.params).toStrictEqual({ stage: 'list', stream: 'stderr', limitBytes: 1024 })
    expect(logger.warn).not.toHaveBeenCalled()
    finish(state)
    await expect(request.cleanup).resolves.toBe(state)
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith('transcript.cleanup.unconfirmed', {
      params: { stage: 'list' },
    })
  })

  it(caseTitle(cases.cancellation), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled')
    vi.mocked(runYtDlp).mockImplementation(() => {
      controller.abort(reason)
      return { result: Promise.resolve(output), cleanup: Promise.resolve(closed) }
    })
    const request = fetchSubtitleInventory(id, controller.signal)
    await expect(request.result).rejects.toBe(reason)
    expect(collectSubtitleCandidates).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toBe(closed)
  })
})
