import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, type Result, success } from '#src/result/index'
import { handleListVideoSubtitles } from '#src/tools/listVideoSubtitles/handleListVideoSubtitles'
import { listVideoSubtitlesOutputSchema } from '#src/tools/listVideoSubtitles/schema/structuredContentSchema'
import { buildSubtitleList } from '#src/tools/videoSubtitles/buildSubtitleList'
import {
  fetchSubtitleInventory,
  type SubtitleInventory,
} from '#src/tools/videoSubtitles/fetchSubtitleInventory'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListVideoSubtitlesSuite } from '#test/cases/unit/tools/listVideoSubtitles/handleListVideoSubtitles'
import { frenchAndEnglishSubtitles as fixture } from '#test/fixtures/subtitleInfo'
import { createSubtitleInventory as inventory } from '#test/fixtures/subtitleInventory'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/tools/videoSubtitles/fetchSubtitleInventory', () => ({
  fetchSubtitleInventory: vi.fn(),
}))
vi.mock('#src/tools/videoSubtitles/buildSubtitleList', { spy: true })
vi.mock('#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage', () => ({
  fetchDefaultAudioLanguage: vi.fn(),
}))
vi.mock('#src/ytDlp/subtitles/fetchSelectedWebVtt', () => ({ fetchSelectedWebVtt: vi.fn() }))
const save = vi.hoisted(() => vi.fn())
vi.mock('#src/tools/getVideoTranscript/createTranscriptStore', () => ({
  createTranscriptStore: () => ({ save }),
}))

const cases = handleListVideoSubtitlesSuite.cases
const video = fixture.id
const empty = { id: video, live_status: 'not_live', subtitles: {}, automatic_captions: {} }
const recording = { ...empty, live_status: 'post_live' }
const listed = vi.mocked(fetchSubtitleInventory)
const trackCleanup = vi.fn<(cleanup: Promise<unknown>) => void>()
const closed = { status: 'closed' } as const
const cleanup = Promise.resolve(closed)

/**
 * Provides separate controls for a pending list result and process cleanup.
 *
 * @returns Functions resolving the inventory and cleanup, plus the registered promise.
 */
const pendingList = () => {
  let finish!: (result: Result<SubtitleInventory>) => void
  let close!: (state: typeof closed) => void
  const pending = new Promise<typeof closed>((resolve) => {
    close = resolve
  })
  const result = new Promise<Result<SubtitleInventory>>((resolve) => {
    finish = resolve
  })
  listed.mockReturnValue({ result, cleanup: pending })
  return { finish, close, pending, result }
}

beforeEach(() => {
  vi.clearAllMocks()
})

afterEach(() => {
  vi.useRealTimers()
  expect(fetchDefaultAudioLanguage).not.toHaveBeenCalled()
  expect(fetchSelectedWebVtt).not.toHaveBeenCalled()
  expect(save).not.toHaveBeenCalled()
})

describe('handleListVideoSubtitles', () => {
  it(caseTitle(cases.complete), async () => {
    const { finish, close, pending } = pendingList()
    const response = handleListVideoSubtitles(
      { video: `https://youtu.be/${video}?t=3` },
      trackCleanup,
      new AbortController().signal,
    )
    expect(listed).toHaveBeenCalledExactlyOnceWith(
      video,
      expect.any(AbortSignal),
      expect.any(Function),
    )
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(pending)
    const endpoint = 'https://www.youtube.com/api/timedtext?lang='
    finish(
      success(
        inventory({
          ...fixture,
          subtitles: {
            ...fixture.subtitles,
            en: [{ ext: 'vtt', url: endpoint + 'en' }],
            zh: [{ ext: 'vtt', url: endpoint + 'zh-Hant' }],
            unknown: [{ ext: 'vtt', url: 'https://example.com/private' }],
          },
        }),
      ),
    )
    const available = { status: 'candidate', unavailableReason: null }
    const expected = listVideoSubtitlesOutputSchema.parse({
      videoId: video,
      subtitles: [
        { language: 'en', subtitleType: 'manual', ...available },
        { language: 'en', subtitleType: 'automatic', ...available },
        {
          language: 'fr',
          subtitleType: 'manual',
          status: 'unavailable',
          unavailableReason: 'noSupportedFormat',
        },
        { language: 'zh-Hant', subtitleType: 'manual', ...available },
        { language: null, subtitleType: 'manual', ...available },
      ],
    })
    await expect(response).resolves.toStrictEqual(success(expected))
    expect(buildSubtitleList).toHaveBeenCalledOnce()
    expect(listed).toHaveBeenCalledOnce()
    close(closed)
    await expect(pending).resolves.toBe(closed)
  })

  it.each(
    caseRows(cases.success, {
      empty: { info: empty, subtitles: [] },
      unavailable: {
        info: { ...empty, subtitles: fixture.subtitles },
        subtitles: [
          {
            language: 'fr',
            subtitleType: 'manual',
            status: 'unavailable',
            unavailableReason: 'noSupportedFormat',
          },
        ],
      },
      recording: {
        info: { ...recording, subtitles: { missing: [{ ext: 'vtt' }] } },
        subtitles: [
          {
            language: null,
            subtitleType: 'manual',
            status: 'unavailable',
            unavailableReason: 'missingDownloadUrl',
          },
        ],
      },
    }),
  )('$name', async ({ data }) => {
    listed.mockReturnValue({ result: Promise.resolve(success(inventory(data.info))), cleanup })
    const result = await handleListVideoSubtitles(
      { video },
      trackCleanup,
      new AbortController().signal,
    )
    expect(result).toStrictEqual(success({ videoId: video, subtitles: data.subtitles }))
    expect(listed).toHaveBeenCalledOnce()
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup)
  })

  it.each(
    caseRows(cases.failed, {
      processing: { value: inventory(recording), code: 3106, params: {} },
      missing: {
        value: inventory({ id: video, subtitles: fixture.subtitles }),
        code: 3107,
        params: { subtitleType: 'automatic' },
      },
      unresolved: {
        value: inventory({ ...fixture, subtitles: { ...fixture.subtitles, pending: [] } }),
        code: 3108,
        params: { subtitleType: 'manual' },
      },
      automatic: { value: inventory(fixture, 'automatic'), code: 3120, params: {} },
      manual: {
        value: inventory({ id: video, subtitles: fixture.subtitles }, 'manual'),
        code: 3120,
        params: {},
      },
      unknown: { value: inventory(recording, 'unknown'), code: 3120, params: {} },
    }),
  )('$name', async ({ data }) => {
    listed.mockReturnValue({ result: Promise.resolve(success(data.value)), cleanup })
    const result = await handleListVideoSubtitles(
      { video },
      trackCleanup,
      new AbortController().signal,
    )
    const error = expectFailureResult(result)
    expect(error.code).toBe(data.code)
    expect(error.params).toStrictEqual(data.params)
    expect(result).not.toHaveProperty('data')
    expect(buildSubtitleList).not.toHaveBeenCalled()
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup)
  })

  it.each(
    caseRows(cases.invalid, {
      empty: { input: '', code: 2001 },
      protocol: { input: `ftp://youtu.be/${video}`, code: 2002 },
      host: { input: `https://example.com/${video}`, code: 2003 },
      path: { input: 'https://www.youtube.com/feed', code: 2004 },
      id: { input: 'https://youtu.be/short', code: 2005 },
    }),
  )('$name', async ({ data }) => {
    const result = await handleListVideoSubtitles(
      { video: data.input },
      trackCleanup,
      new AbortController().signal,
    )
    expect(expectFailureResult(result).code).toBe(data.code)
    expect(listed).not.toHaveBeenCalled()
    expect(trackCleanup).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.acquisition), async () => {
    const original = failure('TRANSCRIPT_LIST_FAILED')
    listed.mockReturnValue({ result: Promise.resolve(original), cleanup })
    const result = await handleListVideoSubtitles(
      { video },
      trackCleanup,
      new AbortController().signal,
    )
    expect(result).toBe(original)
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(cleanup)
    expect(buildSubtitleList).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.preAbort), async () => {
    const reason = new Error('Cancelled')
    await expect(
      handleListVideoSubtitles({ video }, trackCleanup, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(listed).not.toHaveBeenCalled()
    expect(trackCleanup).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.abort), async () => {
    const { finish, close, pending, result } = pendingList()
    const reason = new Error('Cancelled')
    const controller = new AbortController()
    const response = handleListVideoSubtitles({ video }, trackCleanup, controller.signal)
    controller.abort(reason)
    await expect(response).rejects.toBe(reason)
    expect(listed.mock.calls[0]?.[1].reason).toBe(reason)
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(pending)
    finish(success(inventory(fixture)))
    await result
    expect(buildSubtitleList).not.toHaveBeenCalled()
    close(closed)
  })

  it(caseTitle(cases.timeout), async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] })
    const { finish, close, pending, result } = pendingList()
    const response = handleListVideoSubtitles({ video }, trackCleanup, new AbortController().signal)
    vi.advanceTimersByTime(50_000)
    const expired = await response
    expect(expectFailureResult(expired).code).toBe(3118)
    expect(expired).not.toHaveProperty('data')
    expect(listed.mock.calls[0]?.[1].aborted).toBe(true)
    expect(trackCleanup).toHaveBeenCalledExactlyOnceWith(pending)
    finish(success(inventory(fixture)))
    await result
    expect(buildSubtitleList).not.toHaveBeenCalled()
    close(closed)
  })
})
