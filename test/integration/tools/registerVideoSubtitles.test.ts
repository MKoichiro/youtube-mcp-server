import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { formatRecord } from '#src/logging/formatRecord'
import { logger } from '#src/logging/index'
import { success } from '#src/result/index'
import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle, type McpServerLifecycle } from '#src/server/lifecycle'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import { transcriptPageSchema } from '#src/tools/getVideoTranscript/schema/structuredContentSchema'
import { listVideoSubtitlesOutputSchema } from '#src/tools/listVideoSubtitles/schema/structuredContentSchema'
import { fetchDefaultAudioLanguage } from '#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { prepareBinary } from '#src/ytDlp/binary/prepareBinary'
import { runYtDlp } from '#src/ytDlp/process/runYtDlp'
import { fetchSelectedWebVtt } from '#src/ytDlp/subtitles/fetchSelectedWebVtt'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerVideoSubtitlesSuite } from '#test/cases/integration/tools/registerVideoSubtitles'
import { frenchAndEnglishSubtitles } from '#test/fixtures/subtitleInfo'
import { YTF } from '#test/fixtures/youtube'
import { expectSubtitleTools } from '#test/helpers/expectSubtitleTools'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/ytDlp/binary/prepareBinary')
vi.mock('#src/ytDlp/process/runYtDlp')
vi.mock('#src/ytDlp/subtitles/fetchSelectedWebVtt')
vi.mock('#src/youtubeDataApi/audioLanguage/fetchDefaultAudioLanguage')
vi.mock('#src/logging/index', async (original) => ({
  ...(await original<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerVideoSubtitlesSuite.cases
const video = frenchAndEnglishSubtitles.id
const list = 'list-video-subtitles'
const transcript = 'get-video-transcript'
const marker = 'private-caption'
const metadata = {
  ...frenchAndEnglishSubtitles,
  http_headers: { Cookie: marker + '-header' },
  subtitles: {
    ...frenchAndEnglishSubtitles.subtitles,
    jp: [{ ext: 'vtt', url: 'https://www.youtube.com/api/timedtext?lang=ja&sig=' + marker }],
  },
}
const output = {
  exitCode: 0,
  exitSignal: null,
  stdout: JSON.stringify(metadata),
  stderr: marker + '-warning',
}
const candidate = { status: 'candidate', unavailableReason: null }
const rows = [
  { language: 'en', subtitleType: 'automatic', ...candidate },
  {
    language: 'fr',
    subtitleType: 'manual',
    status: 'unavailable',
    unavailableReason: 'noSupportedFormat',
  },
  { language: 'ja', subtitleType: 'manual', ...candidate },
]
const closed = Promise.resolve({ status: 'closed' as const })
const header = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\n'
const download = vi.mocked(fetchSelectedWebVtt)
const command = vi.mocked(runYtDlp)
const report = vi.fn()
const authorize = vi.fn()
const readChannels = vi.fn()
let store: ReturnType<typeof createTranscriptStore>
let lifecycle: McpServerLifecycle
let client: Client

/**
 * Control completion of a simulated process or its cleanup independently of the client.
 *
 * @returns A pending promise with its resolver.
 */
const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

/**
 * Serialize the public log fields used by the application logger.
 *
 * @returns All emitted messages and public diagnostics, without raw exception objects.
 */
const records = () =>
  JSON.stringify(
    [logger.debug, logger.info, logger.warn, logger.error].flatMap((method) =>
      vi.mocked(method).mock.calls.map(([event, fields]) => formatRecord(event, fields)),
    ),
  )

beforeEach(async () => {
  vi.clearAllMocks()
  store = createTranscriptStore()
  vi.spyOn(store, 'save')
  vi.mocked(prepareBinary).mockResolvedValue(success('/cache/yt-dlp'))
  command.mockReturnValue({ result: Promise.resolve(output), cleanup: closed })
  download.mockReturnValue({
    result: Promise.resolve(success(header + marker + '\n')),
    cleanup: closed,
  })
  vi.mocked(fetchDefaultAudioLanguage).mockResolvedValue(success('ja'))
  lifecycle = createMcpServerLifecycle(report)
  const server = createMcpServer(
    {
      youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
      videoAnalysis: null,
      store,
      readConnectedChannels: readChannels,
      getActiveChannelClient: authorize,
      trackCleanup: (cleanup) => lifecycle.trackCleanup(cleanup),
    },
    lifecycle,
    report,
  )
  client = new Client({ name: 'subtitle-client', version: '1.0.0' })
  const [a, b] = InMemoryTransport.createLinkedPair()
  await Promise.all([client.connect(a), server.connect(b)])
  const { tools } = await client.listTools()
  expectSubtitleTools(tools)
})

afterEach(async () => {
  await Promise.all([client.close(), lifecycle.close()])
  expect(authorize).not.toHaveBeenCalled()
  expect(readChannels).not.toHaveBeenCalled()
  expect(report).not.toHaveBeenCalled()
  expect(fetchDefaultAudioLanguage).not.toHaveBeenCalled()
  expect(records()).not.toContain(marker)
})

/**
 * Require the same body as JSON text and structured content on a success or a 3119 failure.
 *
 * @param name - Public subtitle tool name.
 * @param input - Initial arguments or the continuation cursor.
 * @param isError - Expected failure flag, false by default.
 * @returns Structured content for schema and value checks.
 */
const call = async (name: string, input: Record<string, unknown>, isError = false) => {
  const response = await client.callTool({ name, arguments: input })
  expect(response.isError).toBe(isError)
  expect(response.content).toEqual([
    { type: 'text', text: JSON.stringify(response.structuredContent) },
  ])
  return response.structuredContent
}

describe('subtitle tools over MCP', () => {
  it(caseTitle(cases.discovery), async () => {
    expectMcpErrorContaining(
      await client.callTool({ name: list, arguments: { video, languages: ['en'] } }),
      'Input validation error:',
    )
    expect(prepareBinary).not.toHaveBeenCalled()
    expect(await call(list, { video: 'https://youtu.be/' + video })).toStrictEqual({
      videoId: video,
      subtitles: rows,
    })
    expect(command).toHaveBeenCalledOnce()
    expect(download).not.toHaveBeenCalled()
    expect(store.save).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.choose, {
      initial: { input: {}, tag: 'jp' },
      language: { input: { languages: ['EN', 'en', 'ja'] }, tag: 'en' },
      kind: { input: { subtitleType: 'automatic' }, tag: 'en' },
      both: { input: { languages: ['en', 'ja'], subtitleType: 'manual' }, tag: 'jp' },
      region: { input: { languages: ['en-GB', 'en'] }, tag: 'en' },
    }),
  )('$name', async ({ data: { input, tag } }) => {
    const page = await call(transcript, { video, ...input })
    expect(page).toStrictEqual({
      videoId: video,
      language: tag === 'jp' ? 'ja' : 'en',
      subtitleType: tag === 'jp' ? 'manual' : 'automatic',
      segments: [{ startSeconds: 1, endSeconds: 2.5, text: marker }],
      nextCursor: null,
    })
    expect(command).toHaveBeenCalledOnce()
    expect(download).toHaveBeenCalledOnce()
    expect(download.mock.calls[0]?.[2].tag).toBe(tag)
    expect(store.save).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.noMatch, {
      unsupported: { languages: ['fr'] },
      kind: { languages: ['en'], subtitleType: 'manual' },
      region: { languages: ['en-GB'] },
    }),
  )('$name', async ({ data }) => {
    const result = listVideoSubtitlesOutputSchema.parse(await call(list, { video }))
    expect(result.subtitles).toEqual(rows)
    expect(await call(transcript, { video, ...data }, true)).toStrictEqual({
      ...result,
      error: { code: 3119, message: 'No downloadable subtitles match the requested criteria.' },
    })
    expect(command).toHaveBeenCalledTimes(2)
    expect(download).not.toHaveBeenCalled()
    expect(store.save).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.empty, {
      empty: {
        change: {
          stdout: JSON.stringify({
            id: video,
            live_status: 'not_live',
            subtitles: {},
            automatic_captions: {},
          }),
        },
        code: 3109,
      },
      missing: {
        change: { stdout: JSON.stringify({ ...metadata, subtitles: undefined }) },
        code: 3107,
      },
      unknown: {
        change: {
          stdout: JSON.stringify({
            ...metadata,
            subtitles: { ...metadata.subtitles, pending: [] },
          }),
        },
        code: 3108,
      },
      warning: {
        change: {
          stderr:
            'There are missing subtitles languages. Subtitles for these languages are missing: ' +
            marker,
        },
        code: 3120,
      },
      process: { change: { exitCode: 1 }, code: 3102 },
    }),
  )('$name', async ({ data }) => {
    command.mockReturnValue({
      result: Promise.resolve({ ...output, ...data.change }),
      cleanup: closed,
    })
    for (const name of [list, transcript]) {
      if (name === list && data.code === 3109) {
        expect(await call(list, { video })).toStrictEqual({ videoId: video, subtitles: [] })
      } else {
        const result = await client.callTool({ name, arguments: { video } })
        expect(expectMcpErrorContaining(result, '[' + data.code + ']')).not.toContain(marker)
      }
    }
    expect(download).not.toHaveBeenCalled()
    expect(store.save).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pages), async () => {
    const text = marker.repeat(3500)
    download.mockReturnValue({
      result: Promise.resolve(success(header + text + '\n')),
      cleanup: closed,
    })
    const first = transcriptPageSchema.parse(await call(transcript, { video, languages: ['en'] }))
    assert(first.nextCursor !== null)
    const last = transcriptPageSchema.parse(await call(transcript, { cursor: first.nextCursor }))
    expect(last.nextCursor).toBeNull()
    for (const page of [first, last]) {
      expect(page).toMatchObject({
        videoId: video,
        language: 'en',
        subtitleType: 'automatic',
        segments: [{ startSeconds: 1, endSeconds: 2.5, partial: true }],
      })
    }
    expect([...first.segments, ...last.segments].map((s) => s.text).join('')).toBe(text)
    expect(records()).not.toContain(first.nextCursor)
    expect(command).toHaveBeenCalledOnce()
    expect(download).toHaveBeenCalledOnce()
    expect(store.save).toHaveBeenCalledOnce()
  })

  it.each(
    caseRows(cases.cancellation, {
      list: { name: list, stage: 'list' },
      initial: { name: transcript, stage: 'list' },
      download: { name: transcript, stage: 'download' },
    }),
  )('$name', async ({ data: { name, stage } }) => {
    const started = deferred<AbortSignal>()
    const cleanup = deferred<{
      status: 'unconfirmed'
      cause: Error
      directory: string | undefined
    }>()
    const unconfirmed = {
      status: 'unconfirmed' as const,
      cause: new Error(marker),
      directory: stage === 'download' ? marker : undefined,
    }
    const controller = new AbortController()
    const stopped = deferred<void>()
    /**
     * Hold the active command pending until the MCP cancellation reaches its signal.
     *
     * @param signal - Cancellation and timeout signal shared with the active command.
     * @returns A result that rejects when the operation stops, and independently pending cleanup.
     */
    const pending = (signal: AbortSignal) => {
      started.resolve(signal)
      const result = new Promise<never>((_, reject) =>
        signal.addEventListener(
          'abort',
          () => {
            reject(signal.reason instanceof Error ? signal.reason : new Error('Cancelled'))
            stopped.resolve()
          },
          { once: true },
        ),
      )
      return { result, cleanup: cleanup.promise }
    }
    if (stage === 'download') {
      download.mockImplementationOnce((_path, _info, _track, signal) => pending(signal))
    } else {
      command.mockImplementationOnce((_path, _args, _limits, signal) => pending(signal))
    }
    try {
      const request = client.callTool({ name, arguments: { video } }, { signal: controller.signal })
      const signal = await started.promise
      controller.abort(new Error(marker))
      await expect(request).rejects.toBeDefined()
      await stopped.promise
      expect(signal.aborted).toBe(true)
      const done = vi.fn()
      const shutdown = lifecycle.close().then(done)
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(done).not.toHaveBeenCalled()
      cleanup.resolve(unconfirmed)
      await shutdown
      expect(download).toHaveBeenCalledTimes(stage === 'download' ? 1 : 0)
      expect(store.save).not.toHaveBeenCalled()
      expect(logger.warn).toHaveBeenCalledExactlyOnceWith('transcript.cleanup.unconfirmed', {
        params: { stage },
      })
    } finally {
      controller.abort()
      cleanup.resolve(unconfirmed)
    }
  })
})
