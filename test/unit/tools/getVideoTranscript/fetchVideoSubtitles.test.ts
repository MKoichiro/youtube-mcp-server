import { beforeEach, describe, expect, it, vi } from 'vitest'

import { failure, success } from '#src/result/index'
import { fetchVideoSubtitles } from '#src/tools/getVideoTranscript/fetchVideoSubtitles'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import type { SubtitleInfo } from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchVideoSubtitlesSuite } from '#test/cases/unit/tools/getVideoTranscript/fetchVideoSubtitles'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/ytDlp/binary/prepareBinary', () => ({ prepareBinary: vi.fn() }))
vi.mock('#src/ytDlp/subtitles/fetchSubtitleInfo', () => ({ fetchSubtitleInfo: vi.fn() }))
vi.mock('#src/ytDlp/subtitles/fetchSelectedWebVtt', () => ({ fetchSelectedWebVtt: vi.fn() }))
vi.mock('#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage', () => ({
  fetchDefaultAudioLanguage: vi.fn(),
}))

const cases = fetchVideoSubtitlesSuite.cases
const id = YTF.VIDEO_ID.DEFAULT
const client = createYoutubeClient(YTF.API_KEY.DUMMY)
const binary = '/cache/yt-dlp'
const body = 'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n字幕\n'
const closed = { status: 'closed' as const }
const format = (language: string, type: 'manual' | 'automatic' = 'manual') => ({
  ext: 'vtt',
  url: `https://www.youtube.com/api/timedtext?lang=${language}${type === 'automatic' ? '&kind=asr' : ''}`,
})
const english = [format('en-US')]
const japanese = [format('ja')]
const automaticEnglish = [format('en-US', 'automatic')]
const info: SubtitleInfo = {
  id,
  live_status: 'not_live',
  subtitles: { jp: japanese, us: english },
  automatic_captions: { us: automaticEnglish },
}
const list = vi.mocked(fetchSubtitleInfo)
const download = vi.mocked(fetchSelectedWebVtt)
const lookup = vi.mocked(fetchDefaultAudioLanguage)
const provideList = (data: SubtitleInfo) =>
  list.mockReturnValue({
    result: Promise.resolve(data),
    cleanup: Promise.resolve(closed),
  })
const start = (signal = new AbortController().signal, knownAudioLanguage?: string | null) =>
  fetchVideoSubtitles(id, client, signal, knownAudioLanguage)

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(prepareBinary).mockResolvedValue(binary)
  provideList(info)
  lookup.mockResolvedValue(success('ja'))
  download.mockReturnValue({ result: Promise.resolve(body), cleanup: Promise.resolve(closed) })
})

describe('fetchVideoSubtitles', () => {
  it.each(
    caseRows(cases.languages, {
      fetch: {
        known: undefined,
        answer: 'ja',
        tag: 'jp',
        language: 'ja',
        formats: japanese,
        requests: 1,
      },
      unavailable: {
        known: undefined,
        answer: null,
        tag: 'us',
        language: 'en-US',
        formats: english,
        requests: 1,
      },
      known: {
        known: 'ja-JP',
        answer: null,
        tag: 'jp',
        language: 'ja',
        formats: japanese,
        requests: 0,
      },
      knownAbsent: {
        known: null,
        answer: 'ja',
        tag: 'us',
        language: 'en-US',
        formats: english,
        requests: 0,
      },
    }),
  )('$name', async ({ data }) => {
    const { signal } = new AbortController()
    lookup.mockResolvedValue(success(data.answer))
    const request = start(signal, data.known)
    await expect(request.result).resolves.toStrictEqual(
      success({
        status: 'retrieved',
        videoId: id,
        language: data.language,
        subtitleType: 'manual',
        webVtt: body,
      }),
    )
    expect(prepareBinary).toHaveBeenCalledExactlyOnceWith(signal)
    expect(list).toHaveBeenCalledExactlyOnceWith(binary, id, signal)
    expect(lookup).toHaveBeenCalledTimes(data.requests)
    if (data.requests) {
      expect(lookup).toHaveBeenCalledWith(id, client, signal)
    }
    expect(download).toHaveBeenCalledExactlyOnceWith(
      binary,
      info,
      {
        subtitleType: 'manual',
        tag: data.tag,
        language: data.language,
        vttFormats: data.formats,
      },
      signal,
    )
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: closed })
  })

  it.each(
    caseRows(cases.normalization, {
      equivalent: {
        subtitles: { a: [format('EN-us')], b: english, x: [format('invalid_code')] },
        tag: 'a',
        language: 'en-US',
      },
      sameTag: {
        subtitles: { a: [{ ...format('EN-us'), ext: 'srt' }, format('en-US')] },
        tag: 'a',
        language: 'en-US',
      },
      unknown: {
        subtitles: { a: [format('')], b: [format('invalid_code')] },
        tag: 'a',
        language: null,
      },
    }),
  )('$name', async ({ data }) => {
    provideList({ ...info, subtitles: data.subtitles })
    const request = start()
    await expect(request.result).resolves.toStrictEqual(
      success({
        status: 'retrieved',
        videoId: id,
        language: data.language,
        subtitleType: 'manual',
        webVtt: body,
      }),
    )
    expect(lookup).not.toHaveBeenCalled()
    expect(download.mock.calls[0]?.[2].tag).toBe(data.tag)
  })

  it(caseTitle(cases.automatic), async () => {
    const british = [format('en-GB', 'automatic')]
    const automaticInfo = {
      ...info,
      subtitles: {},
      automatic_captions: { us: automaticEnglish, uk: british },
    }
    provideList(automaticInfo)
    lookup.mockResolvedValue(success('en-US'))
    const { signal } = new AbortController()
    const request = start(signal)
    await expect(request.result).resolves.toStrictEqual(
      success({
        status: 'retrieved',
        videoId: id,
        language: 'en-US',
        subtitleType: 'automatic',
        webVtt: body,
      }),
    )
    expect(lookup).toHaveBeenCalledExactlyOnceWith(id, client, signal)
    expect(download).toHaveBeenCalledExactlyOnceWith(
      binary,
      automaticInfo,
      {
        subtitleType: 'automatic',
        tag: 'us',
        language: 'en-US',
        vttFormats: automaticEnglish,
      },
      signal,
    )
  })

  it.each(
    caseRows(cases.stop, {
      live: { fields: { live_status: 'is_live' }, expected: { status: 'live' } },
      upcoming: { fields: { live_status: 'is_upcoming' }, expected: { status: 'upcoming' } },
      unknown: {
        fields: { live_status: 'was_live', is_live: true },
        expected: { status: 'unknown-live-status' },
      },
      archive: {
        fields: { live_status: 'post_live', subtitles: {}, automatic_captions: {} },
        expected: { status: 'archive-processing' },
      },
      empty: {
        fields: { live_status: 'not_live', subtitles: {}, automatic_captions: {} },
        expected: { status: 'no-subtitles' },
      },
      missing: {
        fields: { live_status: 'not_live', subtitles: {} },
        expected: { status: 'missing-list', subtitleType: 'automatic' },
      },
      unresolved: {
        fields: {
          live_status: 'not_live',
          subtitles: {},
          automatic_captions: { first: [], second: [] },
        },
        expected: {
          status: 'unresolved-tags',
          subtitleType: 'automatic',
          tags: ['first', 'second'],
        },
      },
    }),
  )('$name', async ({ data }) => {
    provideList({ id, ...data.fields })
    const request = start()
    await expect(request.result).resolves.toStrictEqual(success(data.expected))
    expect(lookup).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: undefined })
  })

  it(caseTitle(cases.apiFailure), async () => {
    const error = failure('YOUTUBE_NETWORK_ERROR')
    lookup.mockResolvedValue(error)
    const request = start()
    await expect(request.result).resolves.toBe(error)
    expect(download).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: undefined })
  })

  it(caseTitle(cases.prepareFailure), async () => {
    const error = new Error('preparation failed')
    vi.mocked(prepareBinary).mockRejectedValue(error)
    const request = start()
    await expect(request.result).rejects.toBe(error)
    expect(list).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toStrictEqual({ list: undefined, download: undefined })
  })

  it(caseTitle(cases.listFailure), async () => {
    const error = new Error('list failed')
    const state = { status: 'unconfirmed' as const, cause: new Error('process still running') }
    list.mockImplementation(() => ({
      result: Promise.reject(error),
      cleanup: Promise.resolve(state),
    }))
    const request = start()
    await expect(request.result).rejects.toBe(error)
    expect(lookup).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toStrictEqual({ list: state, download: undefined })
  })

  it(caseTitle(cases.downloadFailure), async () => {
    const error = new Error('download failed')
    const state = {
      status: 'unconfirmed' as const,
      cause: new Error('directory remains'),
      directory: '/tmp/subtitle-test',
    }
    let finish!: (value: typeof state) => void
    const cleanup = new Promise<typeof state>((resolve) => {
      finish = resolve
    })
    download.mockImplementation(() => ({ result: Promise.reject(error), cleanup }))
    const request = start()
    await expect(request.result).rejects.toBe(error)
    finish(state)
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: state })
  })

  it(caseTitle(cases.preAbort), () => {
    const reason = new Error('request cancelled')
    expect(() => start(AbortSignal.abort(reason))).toThrow(reason)
    expect(prepareBinary).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.abort, {
      prepare: 'prepare',
      list: 'list',
      lookup: 'lookup',
      download: 'download',
    } as const),
  )('$name', async ({ data: stage }) => {
    const controller = new AbortController()
    const reason = new Error('request cancelled')
    const abort = <T>(value: T) => {
      controller.abort(reason)
      return Promise.resolve(value)
    }
    switch (stage) {
      case 'prepare':
        vi.mocked(prepareBinary).mockImplementation(() => abort(binary))
        break
      case 'list':
        list.mockImplementation(() => ({ result: abort(info), cleanup: Promise.resolve(closed) }))
        break
      case 'lookup':
        lookup.mockImplementation(() => abort(failure('YOUTUBE_NETWORK_ERROR')))
        break
      case 'download':
        download.mockImplementation(() => ({
          result: abort(body),
          cleanup: Promise.resolve(closed),
        }))
        break
    }
    const request = start(controller.signal)
    await expect(request.result).rejects.toBe(reason)
    expect(list).toHaveBeenCalledTimes(stage === 'prepare' ? 0 : 1)
    expect(lookup).toHaveBeenCalledTimes(stage === 'lookup' || stage === 'download' ? 1 : 0)
    expect(download).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
    await expect(request.cleanup).resolves.toStrictEqual({
      list: stage === 'prepare' ? undefined : closed,
      download: stage === 'download' ? closed : undefined,
    })
  })
})
