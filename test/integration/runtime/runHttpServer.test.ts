import { youtube } from '@googleapis/youtube'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { OAuth2ClientOptions } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { resolveAuthStore } from '#src/auth/store/resolveAuthStore'
import { YOUTUBE_READONLY_SCOPE } from '#src/auth/youtubeAccess'
import { logger, shutdownLogging } from '#src/logging/index'
import { success } from '#src/result/index'
import { runApplication } from '#src/runtime/runApplication'
import { createHttpRunner } from '#src/runtime/runHttpServer'
import { fetchVideoSubtitles } from '#src/tools/getVideoTranscript/fetchVideoSubtitles'
import { getVideoTranscriptOutputSchema } from '#src/tools/getVideoTranscript/schema/structuredContentSchema'
import { type HttpServerHandle, startHttpServer } from '#src/transport/http'
import { caseTitle } from '#test/cases/helpers'
import { runHttpServerSuite } from '#test/cases/integration/runtime/runHttpServer'
import { YTF } from '#test/fixtures/youtube'
import { mockAuthStoreWriteLock } from '#test/helpers/mockAuthStoreWriteLock'

// Use the real runner, lifecycle and exit policy. Control only the output and completion of HTTP startup.
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  shutdownLogging: vi.fn().mockResolvedValue(undefined),
  abortLogging: vi.fn(),
}))
vi.mock('#src/transport/http', () => ({ startHttpServer: vi.fn() }))
vi.mock('#src/tools/getVideoTranscript/fetchVideoSubtitles')
vi.mock('#src/auth/store/resolveAuthStore', () => ({ resolveAuthStore: vi.fn() }))

// Use HTTP for MCP and route only Google SDK requests to fixed responses.
const sendToGoogle = vi.hoisted(() => vi.fn<typeof fetch>())
vi.mock('google-auth-library', async (importOriginal) => {
  const sdk = await importOriginal<typeof import('google-auth-library')>()
  return {
    ...sdk,
    OAuth2Client: class extends sdk.OAuth2Client {
      /**
       * Configure the OAuth client to send requests through the Google fixture.
       *
       * @param options - OAuth settings supplied by the application.
       */
      constructor(options: OAuth2ClientOptions) {
        super(options)
        this.transporter.defaults.fetchImplementation = sendToGoogle
      }
    },
  }
})

const cases = runHttpServerSuite.cases
const originalExitCode = process.exitCode

type Gate<T> = {
  readonly promise: Promise<T>
  readonly resolve: (value: T) => void
  readonly reject: (reason: unknown) => void
}

/**
 * Control when startup and cleanup complete.
 *
 * @typeParam T - Value released by the test.
 * @returns A pending promise together with its resolve and reject functions.
 */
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
  sendToGoogle.mockReset()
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
  // Release pending startup and shutdown operations and process listeners even after assertion failures.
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

/**
 * Capture the runner's signal handler and invoke it directly without signaling the OS.
 *
 * @returns The runner's shutdown signal and a function that simulates receiving SIGTERM.
 * @throws If startup did not register the expected signal handlers or HTTP options.
 */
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
  // Let startup reach startHttpServer before requesting shutdown.
  await vi.advanceTimersByTimeAsync(0)
  expect(startHttpServer).toHaveBeenCalledOnce()
  const options = vi.mocked(startHttpServer).mock.calls[0]?.[2]
  if (options === undefined) {
    throw new Error('Expected startup options and shutdown signal.')
  }
  return { signal: options.shutdownSignal, stop: () => stop('SIGTERM') }
}

/**
 * Run the HTTP runner over loopback and close the connection even if the test fails.
 *
 * @param run - Callback that verifies HTTP operations using the connected MCP client.
 * @returns A promise that resolves after successful checks, client disconnection and HTTP runner shutdown.
 * @throws Rejects if the connection, supplied callback or cleanup fails.
 */
const withHttpClient = async (run: (client: Client) => Promise<void>): Promise<void> => {
  vi.useRealTimers()
  const { startHttpServer: listen } =
    await vi.importActual<typeof import('#src/transport/http')>('#src/transport/http')
  const listening = createGate<HttpServerHandle>()
  vi.mocked(startHttpServer).mockImplementationOnce((...args) => {
    const started = listen(...args)
    void started.then(listening.resolve, listening.reject)
    return started
  })
  const runner = createHttpRunner()
  const client = new Client(
    { name: 'runtime-http-test', version: '1.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } },
  )
  runner.start(
    {
      youtubeClient: youtube({
        version: 'v3',
        auth: YTF.API_KEY.DUMMY,
        fetchImplementation: sendToGoogle,
      }),
      videoAnalysis: null,
    },
    {
      youtubeApiKey: YTF.API_KEY.DUMMY,
      gemini: null,
      http: { port: 0, allowedHostnames: ['127.0.0.1'], allowedOriginHostnames: ['localhost'] },
    },
  )
  try {
    const { host, port, path } = await listening.promise
    await client.connect(
      new StreamableHTTPClientTransport(new URL(`http://${host}:${port}${path}`)),
    )
    await run(client)
  } finally {
    // Restore the test clock during shutdown so the deadline timer cannot terminate the test process.
    vi.useFakeTimers()
    await Promise.all([client.close(), runner.shutdown.stop('SIGTERM')])
  }
}

describe('HTTP runner', () => {
  // Continuation fails if the runner creates a new transcript store for every HTTP request.
  it(caseTitle(cases.transcriptAcrossRequests), async () => {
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

    await withHttpClient(async (client) => {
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
    })
  })

  it(caseTitle(cases.playlistsAcrossRequests), async () => {
    const channelId = 'channel-a'
    const playlistId = 'PL-study'
    const state: AuthStoreState = {
      version: 1,
      status: 'ready',
      activeChannelId: channelId,
      clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
      channels: [{ channelId, displayName: 'First', refreshToken: 'test-refresh' }],
    }
    const readRecord = vi.fn(() => Promise.resolve(success(JSON.stringify(state))))
    const withWriteLock = mockAuthStoreWriteLock((operation) => operation(readRecord, vi.fn()))
    vi.mocked(resolveAuthStore).mockReturnValueOnce(success({ readRecord, withWriteLock }))
    sendToGoogle
      .mockResolvedValueOnce(
        Response.json({
          token_type: 'Bearer',
          access_token: 'test-access',
          expires_in: 600,
          scope: YOUTUBE_READONLY_SCOPE,
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          items: [
            { id: playlistId, snippet: { title: 'Study' }, contentDetails: { itemCount: 1 } },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json(
          { error: { errors: [{ reason: 'playlistItemsNotAccessible' }] } },
          { status: 403 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({
          items: [{ snippet: { title: 'First', resourceId: { videoId: YTF.VIDEO_ID.DEFAULT } } }],
        }),
      )

    await withHttpClient(async (client) => {
      await client.listTools()
      expect(readRecord).not.toHaveBeenCalled()
      expect(sendToGoogle).not.toHaveBeenCalled()

      const lists = await client.callTool({ name: 'list-my-playlists', arguments: {} })
      expect(lists).toMatchObject({
        isError: false,
        structuredContent: {
          playlists: [{ playlistId, title: 'Study', itemCount: 1 }],
          nextCursor: null,
        },
      })
      const items = await client.callTool({
        name: 'list-playlist-items',
        arguments: { playlist: playlistId },
      })
      expect(items).toMatchObject({
        isError: false,
        structuredContent: {
          playlistId,
          items: [{ videoId: YTF.VIDEO_ID.DEFAULT, title: 'First' }],
          nextCursor: null,
        },
      })
      expect(resolveAuthStore).toHaveBeenCalledOnce()
      expect(withWriteLock).toHaveBeenCalledOnce()
      const requests = sendToGoogle.mock.calls.map(([input, options]) => {
        const url = new URL(input instanceof Request ? input.url : input)
        return {
          path: url.pathname,
          key: url.searchParams.get('key'),
          bearer: new Headers(options?.headers).get('authorization'),
        }
      })
      expect(requests).toEqual([
        { path: '/token', key: null, bearer: null },
        { path: '/youtube/v3/playlists', key: null, bearer: 'Bearer test-access' },
        { path: '/youtube/v3/playlistItems', key: YTF.API_KEY.DUMMY, bearer: null },
        { path: '/youtube/v3/playlistItems', key: null, bearer: 'Bearer test-access' },
      ])
    })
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

    // If startup wins a race with cancellation, keep logs open until the handle finishes closing.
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

    // A startup rejection carrying this stop request's cancellation reason is expected.
    startGate.reject(signal.reason)
    await vi.advanceTimersByTimeAsync(0)
    expect(shutdownLogging).toHaveBeenCalledOnce()
    expect(closeHandle).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
    expect(logger.info).not.toHaveBeenCalledWith('server.started', expect.anything())
  })
})
