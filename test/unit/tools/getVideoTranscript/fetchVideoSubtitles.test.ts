import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import {
  fetchVideoSubtitles,
  type VideoSubtitleResult,
} from '#src/tools/getVideoTranscript/fetchVideoSubtitles'
import { runWithTranscriptDeadline } from '#src/tools/videoSubtitles/runWithTranscriptDeadline'
import type { SubtitleRow } from '#src/tools/videoSubtitles/subtitleRowSchema'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { YtDlpOutputLimitError } from '#src/ytDlp/process/observeYtDlpProcess'
import * as subtitleCandidates from '#src/ytDlp/subtitles/collectSubtitleCandidates'
import type { SubtitleGaps } from '#src/ytDlp/subtitles/detectSubtitleGaps'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { fetchSubtitleInfo } from '#src/ytDlp/subtitles/fetchSubtitleInfo'
import type { SubtitleInfo } from '#src/ytDlp/subtitles/parseSubtitleInfo'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchVideoSubtitlesSuite } from '#test/cases/unit/tools/getVideoTranscript/fetchVideoSubtitles'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/logging/index', () => ({ logger: { debug: vi.fn(), warn: vi.fn() } }))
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
/**
 * Builds a WebVTT format for a fixture track.
 *
 * @param language - Language used in the timed-text URL.
 * @param type - Track type, defaulting to manual.
 * @returns A format with its extension and URL.
 */
const format = (language: string, type: 'manual' | 'automatic' = 'manual') => ({
  ext: 'vtt',
  url: `https://www.youtube.com/api/timedtext?lang=${language}${type === 'automatic' ? '&kind=asr' : ''}`,
})
const english = [format('en-US')]
const japanese = [format('ja')]
const japaneseSrt = [{ ...format('ja'), ext: 'srt' }]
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
/**
 * Sets up a successful subtitle list command.
 *
 * @param data - Subtitle information returned by the command.
 * @param gaps - Lists affected by the final warning, defaulting to none.
 * @returns The configured list mock, with completed cleanup.
 */
const provideList = (data: SubtitleInfo, gaps: SubtitleGaps = 'none') =>
  list.mockReturnValue({
    result: Promise.resolve(success({ info: data, gaps })),
    cleanup: Promise.resolve(closed),
  })
/**
 * Starts subtitle acquisition with the fixture client and video.
 *
 * @param signal - Cancellation signal, defaulting to an active signal.
 * @param knownAudioLanguage - Previously retrieved audio language. Omit to permit a lookup and pass
 * null for confirmed absence.
 * @returns The acquisition result and cleanup promises.
 * @throws Throws for an already aborted signal. Later cancellation rejects the result.
 */
const start = (signal = new AbortController().signal, knownAudioLanguage?: string | null) =>
  fetchVideoSubtitles(id, {}, client, signal, () => signal.throwIfAborted(), knownAudioLanguage)

/**
 * Checks the exact sequence of stage debug events.
 *
 * @param outcomes - Expected stage outcomes in execution order.
 * @returns No value.
 * @throws Fails if events, order, or timing fields differ.
 */
const expectStageLogs = (
  outcomes: Partial<Record<'prepare' | 'list' | 'download', 'success' | 'failure' | 'cancelled'>>,
) => {
  expect(vi.mocked(logger.debug).mock.calls).toStrictEqual(
    Object.entries(outcomes).flatMap(([stage, outcome]) => [
      ['transcript.stage.started', { params: { stage } }],
      [
        'transcript.stage.completed',
        { params: { stage }, outcome, durationMs: expect.any(Number) as unknown },
      ],
    ]),
  )
}

/**
 * Checks stage events through a failed or cancelled command.
 *
 * @param stage - Command that failed or was cancelled.
 * @param outcome - Expected outcome of that command.
 * @returns No value.
 * @throws Fails if earlier stages or the command report different outcomes.
 */
const expectCommandLogs = (stage: 'list' | 'download', outcome: 'failure' | 'cancelled') => {
  expectStageLogs(
    stage === 'list'
      ? { prepare: 'success', list: outcome }
      : { prepare: 'success', list: 'success', download: outcome },
  )
}

/**
 * Checks cleanup warnings in order.
 *
 * @param stages - Stages expected to report unconfirmed cleanup.
 * @returns No value.
 * @throws Fails if the warning sequence differs.
 */
const expectCleanupWarnings = (...stages: ('list' | 'download')[]) => {
  expect(vi.mocked(logger.warn).mock.calls).toStrictEqual(
    stages.map((stage) => ['transcript.cleanup.unconfirmed', { params: { stage } }]),
  )
}

/**
 * Creates a promise whose settlement the test controls.
 *
 * @returns The pending promise and its resolving function.
 */
const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(prepareBinary).mockResolvedValue(success(binary))
  provideList(info)
  lookup.mockResolvedValue(success('ja'))
  download.mockReturnValue({
    result: Promise.resolve(success(body)),
    cleanup: Promise.resolve(closed),
  })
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
    expectStageLogs({ prepare: 'success', list: 'success', download: 'success' })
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
        vttFormatCount: 1,
        download: { status: 'candidate', unavailableReason: null },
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

  it(caseTitle(cases.classificationDeadline), async () => {
    using clock = vi.spyOn(performance, 'now').mockReturnValue(0)
    const lateFormat = vi.fn(() => format('ja').url)
    provideList({
      ...info,
      subtitles: {
        jp: [
          {
            ext: 'vtt',
            get url() {
              clock.mockReturnValue(50_000)
              return format('ja').url
            },
          },
          {
            ext: 'vtt',
            get url() {
              return lateFormat()
            },
          },
        ],
        us: english,
      },
    })
    let cleanup: ReturnType<typeof fetchVideoSubtitles>['cleanup'] | undefined
    const result = await runWithTranscriptDeadline<VideoSubtitleResult, SubtitleRow[]>(
      new AbortController().signal,
      (signal, checkDeadline) => {
        const request = fetchVideoSubtitles(id, {}, client, signal, checkDeadline)
        cleanup = request.cleanup
        return request.result
      },
    )
    expect(expectFailureResult(result).code).toBe(3118)
    expect(lateFormat).not.toHaveBeenCalled()
    expect(list).toHaveBeenCalledOnce()
    expect(lookup).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    await expect(cleanup).resolves.toStrictEqual({ list: closed, download: undefined })
  })

  it(caseTitle(cases.legacyPriority), async () => {
    using classify = vi.spyOn(subtitleCandidates, 'collectSubtitleCandidates')
    provideList(
      { ...info, subtitles: { jp: japanese }, automatic_captions: { other: [] } },
      'automatic',
    )
    const request = start()
    await expect(request.result).resolves.toMatchObject({
      ok: true,
      data: { subtitleType: 'manual', language: 'ja' },
    })
    expect(list).toHaveBeenCalledOnce()
    expect(classify).toHaveBeenCalledOnce()
    expect(lookup).not.toHaveBeenCalled()
    expect(download).toHaveBeenCalledOnce()
    expect(download.mock.calls[0]?.[2].tag).toBe('jp')
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: closed })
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
        vttFormatCount: 1,
        download: { status: 'candidate', unavailableReason: null },
        vttFormats: automaticEnglish,
      },
      signal,
    )
  })

  it.each(
    caseRows(cases.stop, {
      live: {
        fields: { live_status: 'is_live' },
        name: 'TRANSCRIPT_STREAM_UNAVAILABLE',
        code: 3105,
        params: { state: 'live' },
      },
      upcoming: {
        fields: { live_status: 'is_upcoming' },
        name: 'TRANSCRIPT_STREAM_UNAVAILABLE',
        code: 3105,
        params: { state: 'upcoming' },
      },
      unknown: {
        fields: { live_status: 'was_live', is_live: true },
        name: 'TRANSCRIPT_LIVE_STATUS_UNKNOWN',
        code: 3104,
        params: {},
      },
      archive: {
        fields: { live_status: 'post_live', subtitles: {}, automatic_captions: {} },
        name: 'TRANSCRIPT_ARCHIVE_PROCESSING',
        code: 3106,
        params: {},
      },
      empty: {
        fields: { live_status: 'not_live', subtitles: {}, automatic_captions: {} },
        name: 'TRANSCRIPT_NO_SUBTITLES',
        code: 3109,
        params: {},
      },
      missing: {
        fields: { live_status: 'not_live', subtitles: {} },
        name: 'TRANSCRIPT_LIST_MISSING',
        code: 3107,
        params: { subtitleType: 'automatic' },
      },
      missingManual: {
        fields: { live_status: 'not_live', automatic_captions: { en: automaticEnglish } },
        name: 'TRANSCRIPT_LIST_MISSING',
        code: 3107,
        params: { subtitleType: 'manual' },
      },
      unresolved: {
        fields: {
          live_status: 'not_live',
          subtitles: {},
          automatic_captions: { first: [], second: [] },
        },
        name: 'TRANSCRIPT_CANDIDATES_UNRESOLVED',
        code: 3108,
        params: { subtitleType: 'automatic' },
      },
      unresolvedManual: {
        fields: {
          live_status: 'not_live',
          subtitles: { first: [], second: [] },
          automatic_captions: { en: automaticEnglish },
        },
        name: 'TRANSCRIPT_CANDIDATES_UNRESOLVED',
        code: 3108,
        params: { subtitleType: 'manual' },
      },
    }),
  )('$name', async ({ data }) => {
    provideList({ id, ...data.fields })
    const request = start()
    const error = expectFailureResult(await request.result)
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe(data.name)
    expect(error.code).toBe(data.code)
    expectStageLogs({ prepare: 'success', list: 'success' })
    expect(error.params).toStrictEqual(data.params)
    expect(lookup).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: undefined })
  })

  it.each(
    caseRows(cases.webVttUnavailable, {
      preferredLanguage: {
        subtitles: { jp: japaneseSrt, us: english },
        automatic_captions: {},
        kind: 'manual',
      },
      missingUrl: {
        subtitles: { jp: [{ ext: 'vtt' }] },
        automatic_captions: { us: automaticEnglish },
        kind: 'automatic',
      },
      automatic: {
        subtitles: {},
        automatic_captions: { jp: [{ ...format('ja', 'automatic'), ext: 'srt' }] },
        kind: null,
      },
    }),
  )('$name', async ({ data }) => {
    provideList({ ...info, subtitles: data.subtitles, automatic_captions: data.automatic_captions })
    const request = start()
    const result = await request.result
    expect(list).toHaveBeenCalledOnce()
    expect(lookup).not.toHaveBeenCalled()
    if (data.kind === null) {
      expect(expectFailureResult(result).code).toBe(3119)
      expect(result.data).toStrictEqual([
        {
          language: 'ja',
          subtitleType: 'automatic',
          status: 'unavailable',
          unavailableReason: 'noSupportedFormat',
        },
      ])
      expect(download).not.toHaveBeenCalled()
      await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: undefined })
      return
    }
    expect(result).toMatchObject({ ok: true, data: { language: 'en-US', subtitleType: data.kind } })
    expect(download).toHaveBeenCalledOnce()
    expect(download.mock.calls[0]?.[2].tag).toBe('us')
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: closed })
  })

  it(caseTitle(cases.noRetry), async () => {
    const failed = failure('TRANSCRIPT_DOWNLOAD_FAILED')
    download.mockReturnValue({ result: Promise.resolve(failed), cleanup: Promise.resolve(closed) })
    const signal = new AbortController().signal
    const request = fetchVideoSubtitles(id, { languages: ['ja', 'en'] }, client, signal, () =>
      signal.throwIfAborted(),
    )
    await expect(request.result).resolves.toBe(failed)
    expect(lookup).not.toHaveBeenCalled()
    expect(download).toHaveBeenCalledOnce()
    expect(download.mock.calls[0]?.[2].tag).toBe('jp')
  })

  it(caseTitle(cases.unselectedWithoutWebVtt), async () => {
    provideList({ ...info, subtitles: { jp: japaneseSrt, us: english } })
    const request = start(new AbortController().signal, 'en-US')
    await expect(request.result).resolves.toStrictEqual(
      success({
        status: 'retrieved',
        videoId: id,
        language: 'en-US',
        subtitleType: 'manual',
        webVtt: body,
      }),
    )
    expect(lookup).not.toHaveBeenCalled()
    expect(download).toHaveBeenCalledOnce()
    expect(download.mock.calls[0]?.[2].tag).toBe('us')
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: closed })
    expectCleanupWarnings()
  })

  it(caseTitle(cases.apiFailure), async () => {
    const error = failure('YOUTUBE_NETWORK_ERROR')
    lookup.mockResolvedValue(error)
    const request = start()
    await expect(request.result).resolves.toBe(error)
    expect(download).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toStrictEqual({ list: closed, download: undefined })
  })

  it(caseTitle(cases.prepareFailureResult), async () => {
    const failed = failure('TRANSCRIPT_PREPARATION_FAILED')
    vi.mocked(prepareBinary).mockResolvedValue(failed)
    const request = start()
    await expect(request.result).resolves.toBe(failed)
    expectStageLogs({ prepare: 'failure' })
    expect(list).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(download).not.toHaveBeenCalled()
    await expect(request.cleanup).resolves.toStrictEqual({ list: undefined, download: undefined })
    expectCleanupWarnings()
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

  it.each(
    caseRows(cases.commandExit, {
      list: { stage: 'list', name: 'TRANSCRIPT_LIST_FAILED' },
      download: { stage: 'download', name: 'TRANSCRIPT_DOWNLOAD_FAILED' },
    } as const),
  )('$name', async ({ data: { stage, name } }) => {
    const cause = { exitCode: 1, exitSignal: null, stderr: 'command failed' }
    const exit = failure(name, { cause })
    let finish!: (value: typeof closed) => void
    const cleanup = new Promise<typeof closed>((resolve) => {
      finish = resolve
    })
    const operation = { result: Promise.resolve(exit), cleanup }
    if (stage === 'list') {
      list.mockReturnValue(operation)
    } else {
      download.mockReturnValue(operation)
    }

    const request = start()
    await expect(request.result).resolves.toBe(exit)
    expectCommandLogs(stage, 'failure')
    expect(lookup).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
    expect(download).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
    const state = { status: 'closed' as const }
    finish(state)
    const completed = await request.cleanup
    expect(completed[stage]).toBe(state)
    expect(completed).toStrictEqual({
      list: stage === 'list' ? state : closed,
      download: stage === 'download' ? state : undefined,
    })
  })

  it.each(caseRows(cases.commandStartFailure, { list: 'list', download: 'download' } as const))(
    '$name',
    async ({ data: stage }) => {
      const cause = new Error('command failed to start')
      /**
       * Simulates failure before a subtitle command can start.
       *
       * @returns Never returns normally.
       * @throws Throws the configured startup cause.
       */
      const failToStart = () => {
        throw cause
      }
      if (stage === 'list') {
        list.mockImplementation(failToStart)
      } else {
        download.mockImplementation(failToStart)
      }
      const request = start()
      await expect(request.result).rejects.toBe(cause)
      expectCommandLogs(stage, 'failure')
      await expect(request.cleanup).resolves.toStrictEqual({
        list: stage === 'list' ? undefined : closed,
        download: undefined,
      })
    },
  )

  it.each(
    caseRows(cases.outputLimit, {
      listStdout: { stage: 'list', stream: 'stdout', limitBytes: 100 },
      listStderr: { stage: 'list', stream: 'stderr', limitBytes: 200 },
      downloadStdout: { stage: 'download', stream: 'stdout', limitBytes: 300 },
      downloadStderr: { stage: 'download', stream: 'stderr', limitBytes: 400 },
    } as const),
  )('$name', async ({ data }) => {
    const { stage, stream, limitBytes } = data
    const cause = new YtDlpOutputLimitError(stream, limitBytes)
    const listState = { status: 'unconfirmed' as const, cause: new Error('process still running') }
    const downloadState = { ...listState, directory: '/tmp/subtitle-test' }
    let finish!: () => void
    const cleanup = new Promise<void>((resolve) => {
      finish = resolve
    })
    if (stage === 'list') {
      list.mockImplementation(() => ({
        result: Promise.reject(cause),
        cleanup: cleanup.then(() => listState),
      }))
    } else {
      download.mockImplementation(() => ({
        result: Promise.reject(cause),
        cleanup: cleanup.then(() => downloadState),
      }))
    }

    const request = start()
    const error = expectFailureResult(await request.result)
    expect(error).toBeInstanceOf(AppError)
    expect(error.name).toBe('TRANSCRIPT_PROCESS_OUTPUT_TOO_LARGE')
    expect(error.code).toBe(3112)
    expect(error.params).toStrictEqual(data)
    expect(error.cause).toBe(cause)
    expect(lookup).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
    expect(download).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
    expectCleanupWarnings()
    finish()
    await expect(request.cleanup).resolves.toStrictEqual({
      list: stage === 'list' ? listState : closed,
      download: stage === 'download' ? downloadState : undefined,
    })
    expectCleanupWarnings(stage)
  })

  it.each(caseRows(cases.abortOutputLimit, { list: 'list', download: 'download' } as const))(
    '$name',
    async ({ data: stage }) => {
      const controller = new AbortController()
      const reason = new Error('request cancelled')
      /**
       * Aborts the request while arranging a command output failure.
       *
       * @returns A rejected command result and a fulfilled cleanup promise.
       */
      const fail = () => {
        controller.abort(reason)
        return {
          result: Promise.reject(new YtDlpOutputLimitError('stderr', 100)),
          cleanup: Promise.resolve(closed),
        }
      }
      if (stage === 'list') {
        list.mockImplementation(fail)
      } else {
        download.mockImplementation(fail)
      }

      const request = start(controller.signal)
      await expect(request.result).rejects.toBe(reason)
      expectCommandLogs(stage, 'cancelled')
      expect(lookup).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
      expect(download).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
      await expect(request.cleanup).resolves.toStrictEqual({
        list: closed,
        download: stage === 'download' ? closed : undefined,
      })
    },
  )

  it(caseTitle(cases.listFailure), async () => {
    const error = new RangeError(new YtDlpOutputLimitError('stdout', 100).message)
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
    const error = new RangeError(new YtDlpOutputLimitError('stderr', 400).message)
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

  it(caseTitle(cases.independentCleanupWarnings), async () => {
    const listState = { status: 'unconfirmed' as const, cause: new Error('private list cause') }
    const downloadState = {
      status: 'unconfirmed' as const,
      cause: new Error('private download cause'),
      directory: '/private/subtitles',
    }
    const listCleanup = deferred<typeof listState>()
    const downloadResult = deferred<string>()
    const firstWarning = deferred<void>()
    vi.mocked(logger.warn).mockImplementationOnce(() => firstWarning.resolve())
    list.mockReturnValue({
      result: Promise.resolve(success({ info, gaps: 'none' as const })),
      cleanup: listCleanup.promise,
    })
    download.mockReturnValue({
      result: downloadResult.promise.then((text) => success(text)),
      cleanup: Promise.resolve(downloadState),
    })

    const request = start()
    await firstWarning.promise
    expectCleanupWarnings('download')
    downloadResult.resolve(body)
    await expect(request.result).resolves.toMatchObject({ ok: true, data: { webVtt: body } })

    listCleanup.resolve(listState)
    const completed = await request.cleanup
    expect(completed.download).toBe(downloadState)
    expect(completed.list).toBe(listState)
    await expect(request.cleanup).resolves.toBe(completed)
    expectCleanupWarnings('download', 'list')
  })

  it(caseTitle(cases.cancelledCleanupWarning), async () => {
    const controller = new AbortController()
    const reason = new Error('private cancellation reason')
    const state = { status: 'unconfirmed' as const, cause: new Error('private cleanup cause') }
    const cleanup = deferred<typeof state>()
    list.mockImplementation(() => {
      controller.abort(reason)
      return { result: Promise.reject(reason), cleanup: cleanup.promise }
    })

    const request = start(controller.signal)
    await expect(request.result).rejects.toBe(reason)
    expectCleanupWarnings()
    cleanup.resolve(state)
    const completed = await request.cleanup
    expect(completed.list).toBe(state)
    expect(completed.download).toBeUndefined()
    expectCleanupWarnings('list')
  })

  it(caseTitle(cases.preAbort), () => {
    const reason = new Error('request cancelled')
    expect(() => start(AbortSignal.abort(reason))).toThrow(reason)
    expectStageLogs({})
    expect(prepareBinary).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.abort, {
      prepare: 'prepare',
      prepareFailure: 'prepareFailure',
      list: 'list',
      lookup: 'lookup',
      download: 'download',
    } as const),
  )('$name', async ({ data: stage }) => {
    const controller = new AbortController()
    const reason = new Error('request cancelled')
    /**
     * Aborts the request as a stage completes.
     *
     * @param value - Stage result to resolve after cancellation.
     * @returns A promise resolving to the supplied stage result.
     */
    const abort = <T>(value: T) => {
      controller.abort(reason)
      return Promise.resolve(value)
    }
    switch (stage) {
      case 'prepare':
        vi.mocked(prepareBinary).mockImplementation(() => abort(success(binary)))
        break
      case 'prepareFailure':
        vi.mocked(prepareBinary).mockImplementation(() =>
          abort(failure('TRANSCRIPT_PREPARATION_FAILED')),
        )
        break
      case 'list':
        list.mockImplementation(() => ({
          result: abort(success({ info, gaps: 'none' as const })),
          cleanup: Promise.resolve(closed),
        }))
        break
      case 'lookup':
        lookup.mockImplementation(() => abort(failure('YOUTUBE_NETWORK_ERROR')))
        break
      case 'download':
        download.mockImplementation(() => ({
          result: abort(success(body)),
          cleanup: Promise.resolve(closed),
        }))
        break
    }
    const request = start(controller.signal)
    await expect(request.result).rejects.toBe(reason)
    const listStarted = stage !== 'prepare' && stage !== 'prepareFailure'
    expect(list).toHaveBeenCalledTimes(listStarted ? 1 : 0)
    expect(lookup).toHaveBeenCalledTimes(stage === 'lookup' || stage === 'download' ? 1 : 0)
    expect(download).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
    await expect(request.cleanup).resolves.toStrictEqual({
      list: listStarted ? closed : undefined,
      download: stage === 'download' ? closed : undefined,
    })
  })
})
