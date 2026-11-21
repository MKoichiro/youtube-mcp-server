import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { logger, shutdownLogging } from '#src/logging/index'
import { success } from '#src/result/index'
import { runApplication } from '#src/runtime/runApplication'
import { createHttpRunner } from '#src/runtime/runHttpServer'
import { fetchVideoSubtitles } from '#src/tools/getVideoTranscript/fetchVideoSubtitles'
import { getVideoTranscriptOutputSchema } from '#src/tools/getVideoTranscript/schema/structuredContentSchema'
import { type HttpServerHandle, startHttpServer } from '#src/transport/http'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseTitle } from '#test/cases/helpers'
import { runHttpServerSuite } from '#test/cases/integration/runtime/runHttpServer'
import { YTF } from '#test/fixtures/youtube'

// runner・lifecycle・終了方針は実物を使い，出力先と HTTP 起動の完了時点だけを制御する．
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  shutdownLogging: vi.fn().mockResolvedValue(undefined),
  abortLogging: vi.fn(),
}))
vi.mock('#src/transport/http', () => ({ startHttpServer: vi.fn() }))
vi.mock('#src/tools/getVideoTranscript/fetchVideoSubtitles')

const cases = runHttpServerSuite.cases
const originalExitCode = process.exitCode

type Gate<T> = {
  readonly promise: Promise<T>
  readonly resolve: (value: T) => void
  readonly reject: (reason: unknown) => void
}

/** 起動と後始末の完了時点をテスト側で制御する． */
const createGate = <T>(): Gate<T> => {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

let startGate: Gate<HttpServerHandle>
let closeGate: Gate<void>
let handle: HttpServerHandle
let closeHandle: () => Promise<void>
let forceCloseHandle: () => void
let signalListeners: { signal: 'SIGINT' | 'SIGTERM'; listener: NodeJS.SignalsListener }[]
let processListeners: Parameters<typeof process.removeListener>[]

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  vi.stubEnv('YOUTUBE_API_KEY', 'test-api-key')
  vi.stubEnv('HTTP_PORT', '3000')
  vi.stubEnv('HTTP_ALLOWED_HOSTS', 'localhost')
  vi.stubEnv('HTTP_ALLOWED_ORIGINS', 'localhost')
  process.exitCode = undefined
  startGate = createGate<HttpServerHandle>()
  closeGate = createGate<void>()
  closeHandle = vi.fn(() => closeGate.promise)
  forceCloseHandle = vi.fn()
  handle = {
    host: '127.0.0.1',
    port: 3000,
    path: '/mcp',
    close: closeHandle,
    forceClose: forceCloseHandle,
  }
  signalListeners = []
  processListeners = []
  vi.mocked(startHttpServer).mockReturnValue(startGate.promise)
})

afterEach(async () => {
  // 途中で assertion が失敗しても，保留した起動・終了と process の listener を回収する．
  startGate.resolve(handle)
  closeGate.resolve()
  await vi.advanceTimersByTimeAsync(0)
  for (const [event, listener] of processListeners) {
    process.removeListener(event, listener)
  }
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  process.exitCode = originalExitCode
})

/** 実 runner が登録した handler を回収し，signal handler を直接呼んで OS への送信を避ける． */
const startRunner = async (): Promise<{ signal: AbortSignal; stop: () => void }> => {
  const on = vi.spyOn(process, 'on')
  runApplication('http')
  for (const [signal, listener] of on.mock.calls) {
    processListeners.push([signal, listener])
    if (signal === 'SIGINT' || signal === 'SIGTERM') {
      signalListeners.push({ signal, listener: listener as NodeJS.SignalsListener })
    }
  }
  expect(signalListeners.map((entry) => entry.signal)).toEqual(['SIGINT', 'SIGTERM'])
  const stop = signalListeners.find((entry) => entry.signal === 'SIGTERM')?.listener
  if (stop === undefined) {
    throw new Error('Expected the HTTP runner to register SIGTERM.')
  }
  // 起動 Promise の処理を進め，startHttpServer に到達してから停止する．
  await vi.advanceTimersByTimeAsync(0)
  expect(startHttpServer).toHaveBeenCalledOnce()
  const options = vi.mocked(startHttpServer).mock.calls[0]?.[2]
  if (options === undefined) {
    throw new Error('Expected startup options and shutdown signal.')
  }
  return { signal: options.shutdownSignal, stop: () => stop('SIGTERM') }
}

describe('HTTP runner', () => {
  // 実 runner の factory が HTTP 要求ごとに新しい字幕保持領域を作ると，続きの取得に失敗する．
  it(caseTitle(cases.transcriptAcrossRequests), async () => {
    vi.useRealTimers()
    const { startHttpServer: listen } =
      await vi.importActual<typeof import('#src/transport/http')>('#src/transport/http')
    const listening = createGate<HttpServerHandle>()
    vi.mocked(startHttpServer).mockImplementationOnce((...args) => {
      const started = listen(...args)
      void started.then(listening.resolve, listening.reject)
      return started
    })
    const text = 'x'.repeat(60_000)
    vi.mocked(fetchVideoSubtitles).mockReturnValueOnce({
      result: Promise.resolve(
        success({
          status: 'retrieved',
          videoId: YTF.VIDEO_ID.DEFAULT,
          language: 'en',
          subtitleType: 'manual',
          webVtt: `WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n${text}\n`,
        }),
      ),
      cleanup: Promise.resolve({ list: { status: 'closed' }, download: { status: 'closed' } }),
    })

    const runner = createHttpRunner()
    const client = new Client(
      { name: 'transcript-http-test', version: '1.0.0' },
      { versionNegotiation: { mode: { pin: '2026-07-28' } } },
    )
    runner.start(createYoutubeClient(YTF.API_KEY.DUMMY), {
      youtubeApiKey: YTF.API_KEY.DUMMY,
      http: { port: 0, allowedHostnames: ['127.0.0.1'], allowedOriginHostnames: ['localhost'] },
    })
    try {
      const { host, port, path } = await listening.promise
      await client.connect(
        new StreamableHTTPClientTransport(new URL(`http://${host}:${port}${path}`)),
      )
      const first = await client.callTool({
        name: 'get-video-transcript',
        arguments: { video: YTF.VIDEO_ID.DEFAULT },
      })
      expect(first.isError).toBe(false)
      const firstPage = getVideoTranscriptOutputSchema.parse(first.structuredContent)
      assert(typeof firstPage.nextCursor === 'string')
      const next = await client.callTool({
        name: 'get-video-transcript',
        arguments: { cursor: firstPage.nextCursor },
      })
      expect(next.isError).toBe(false)
      const lastPage = getVideoTranscriptOutputSchema.parse(next.structuredContent)
      expect(lastPage.nextCursor).toBeNull()
      expect(
        [...firstPage.segments, ...lastPage.segments].map((segment) => segment.text).join(''),
      ).toBe(text)
      expect(fetchVideoSubtitles).toHaveBeenCalledOnce()
    } finally {
      // 終了期限タイマーがテストプロセスを終了しないよう，停止時はテスト用の時計に戻す．
      vi.useFakeTimers()
      await Promise.all([client.close(), runner.shutdown.stop('SIGTERM')])
    }
  })

  it(caseTitle(cases.lateStartupAfterStop), async () => {
    const { signal, stop } = await startRunner()
    expect(signal.aborted).toBe(false)

    stop()
    expect(signal.aborted).toBe(true)
    expect(process.exitCode).toBe(143)
    expect(logger.info).toHaveBeenCalledWith('server.stopping', {
      reason: 'SIGTERM',
      exitCode: 143,
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(shutdownLogging).not.toHaveBeenCalled()

    // 中止と競合して起動が成功しても，handle の終了待機を完了するまでログを閉じない．
    startGate.resolve(handle)
    await vi.advanceTimersByTimeAsync(0)
    expect(closeHandle).toHaveBeenCalledOnce()
    expect(shutdownLogging).not.toHaveBeenCalled()
    expect(logger.info).not.toHaveBeenCalledWith('server.started', expect.anything())

    closeGate.resolve()
    await vi.advanceTimersByTimeAsync(0)
    expect(shutdownLogging).toHaveBeenCalledOnce()
    expect(forceCloseHandle).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.abortedStartupAfterStop), async () => {
    const { signal, stop } = await startRunner()
    stop()
    expect(signal.aborted).toBe(true)
    expect(process.exitCode).toBe(143)
    await vi.advanceTimersByTimeAsync(0)
    expect(shutdownLogging).not.toHaveBeenCalled()

    // 起動の拒否がこの停止要求の中止理由であれば，異常として記録しない．
    startGate.reject(signal.reason)
    await vi.advanceTimersByTimeAsync(0)
    expect(shutdownLogging).toHaveBeenCalledOnce()
    expect(closeHandle).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
    expect(logger.info).not.toHaveBeenCalledWith('server.started', expect.anything())
  })
})
