import { once } from 'node:events'
import {
  type ClientRequest,
  type IncomingMessage,
  request,
  type RequestListener,
  Server,
  type ServerResponse,
} from 'node:http'
import { text } from 'node:stream/consumers'

import { youtube } from '@googleapis/youtube'
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import type { McpServerFactory } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle, type ReportError } from '#src/server/lifecycle'
import { SERVER_INFO } from '#src/serverInfo'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { type HttpServerHandle, startHttpServer } from '#src/transport/http'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { httpTransportSuite } from '#test/cases/integration/transport/http'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { respondWithYoutubeVideo } from '#test/fixtures/youtubeVideoHttpServer'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const cases = httpTransportSuite.cases
const protocols = { legacy: 'legacy', modern: 'modern' } as const
const requestOptions = { timeout: 3_000 }
const config = {
  port: 0,
  allowedHostnames: ['127.0.0.1', 'localhost'],
  allowedOriginHostnames: ['localhost'],
}

// Tool と SDK の処理は実物を使い，終了時のログを観測する部分だけ差し替える．
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const handleYoutubeRequest = vi.fn<RequestListener>()
const reportError = vi.fn<ReportError>()
const onServerError = vi.fn<ReportError>()
const clients: Client[] = []
const handles: HttpServerHandle[] = []
const requests: ClientRequest[] = []
const pendingCalls: Promise<unknown>[] = []
let youtubeServer: YoutubeHttpServer
let lifecycle: ReturnType<typeof createMcpServerLifecycle>
let factory: ReturnType<typeof vi.fn<McpServerFactory>>

const endpoint = (handle: HttpServerHandle): URL => new URL(`http://127.0.0.1:${handle.port}/mcp`)

const start = async (signal = new AbortController().signal): Promise<HttpServerHandle> => {
  const handle = await startHttpServer(factory, config, {
    shutdownSignal: signal,
    reportError,
    onServerError,
  })
  handles.push(handle)
  return handle
}

const connect = async (
  handle: HttpServerHandle,
  protocol: 'legacy' | 'modern',
): Promise<Client> => {
  const client = new Client(
    { name: 'http-transport-test', version: '1.0.0' },
    {
      versionNegotiation: {
        mode: protocol === 'modern' ? { pin: '2026-07-28' } : 'legacy',
      },
    },
  )
  clients.push(client)
  const transport = new StreamableHTTPClientTransport(endpoint(handle), {
    // legacy は Origin なし，modern は port 付きの許可 Origin で検証する．
    requestInit: protocol === 'modern' ? { headers: { origin: 'http://localhost:4321' } } : {},
  })
  await client.connect(transport, { timeout: 3_000 })
  return client
}

const callVideo = (client: Client): ReturnType<Client['callTool']> => {
  const pending = client.callTool(
    { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] } },
    requestOptions,
  )
  pendingCalls.push(pending)
  void pending.catch(() => {})
  return pending
}

beforeEach(async () => {
  vi.resetAllMocks()
  handleYoutubeRequest.mockImplementation(respondWithYoutubeVideo)
  youtubeServer = await createYoutubeHttpServer(handleYoutubeRequest)
  const youtubeClient = youtube({
    version: 'v3',
    auth: YTF.API_KEY.DUMMY,
    rootUrl: youtubeServer.rootUrl,
  })
  lifecycle = createMcpServerLifecycle(reportError)
  const dependencies = createToolDependencies(youtubeClient, (cleanup) =>
    lifecycle.trackCleanup(cleanup),
  )
  factory = vi.fn(() => createMcpServer(dependencies, lifecycle, reportError))
})

afterEach(async () => {
  try {
    const pendingLifecycle = lifecycle.close()
    const pendingHttp = handles.map((handle) => {
      const closing = handle.close()
      handle.forceClose()
      return closing
    })
    for (const outgoing of requests) {
      outgoing.destroy()
    }
    await Promise.allSettled(clients.map((client) => client.close()))
    // 途中で試験が失敗しても，保留した上流接続を解放して Tool の終了を待つ．
    await youtubeServer.close()
    await Promise.all([pendingLifecycle, ...pendingHttp])
    await Promise.allSettled(pendingCalls)
  } finally {
    clients.length = 0
    handles.length = 0
    requests.length = 0
    pendingCalls.length = 0
    vi.restoreAllMocks()
  }
})

describe('HTTP transport', () => {
  // protocol を明示し，同じ factory が公開契約と通常失敗を両経路で提供する．
  it.each(caseRows(cases.toolContract, protocols))('$name', async ({ data: protocol }) => {
    const handle = await start()
    const client = await connect(handle, protocol)
    const { tools } = await client.listTools(undefined, requestOptions)

    expect(client.getServerVersion()).toEqual({
      name: SERVER_INFO.NAME,
      version: SERVER_INFO.VERSION,
    })
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'get-video-info',
      'get-video-transcript',
      'list-my-playlists',
      'list-playlist-items',
    ])
    expect(tools.find((tool) => tool.name === 'get-video-info')).toMatchObject({
      name: 'get-video-info',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        required: ['videos'],
        properties: { videos: { type: 'array' } },
      },
      // 旧プロトコルでは，SDK が配列の出力スキーマを result キーのオブジェクトへ包む．
      outputSchema: { type: protocol === 'modern' ? 'array' : 'object' },
    })
    expect(tools.find((tool) => tool.name === 'get-video-transcript')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        minProperties: 1,
        maxProperties: 1,
        properties: { video: { type: 'string' }, cursor: { type: 'string' } },
      },
      outputSchema: {
        type: 'object',
        required: ['videoId', 'language', 'subtitleType', 'segments', 'nextCursor'],
      },
    })
    expect(tools.find((tool) => tool.name === 'list-my-playlists')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: { properties: { cursor: { type: 'string' }, pageSize: { type: 'integer' } } },
      outputSchema: { type: 'object', required: ['playlists', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-playlist-items')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: { properties: { playlist: { type: 'string' }, cursor: { type: 'string' } } },
      outputSchema: { type: 'object', required: ['playlistId', 'items', 'nextCursor'] },
    })
    expect(youtubeServer.requests).toHaveLength(0)

    const result = await callVideo(client)
    expect(result.isError).toBe(false)
    // テキストは両プロトコルとも結果の配列で，構造化結果だけが包装の有無で異なる．
    const items =
      protocol === 'modern'
        ? result.structuredContent
        : (result.structuredContent as { result: unknown }).result
    expect(items).toMatchObject([
      {
        input: YTF.VIDEO_ID.DEFAULT,
        error: null,
        result: {
          videoId: YTF.VIDEO_ID.DEFAULT,
          title: 'E2E video',
          publishedAt: '2026-01-02T03:04:05.000Z',
          durationSeconds: 90,
          normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
        },
      },
    ])
    expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(items) }])

    const failure = await client.callTool(
      { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.HTTP_403 }] } },
      requestOptions,
    )
    expectMcpErrorContaining(failure, '[3009]')
    expect((await client.listTools(undefined, requestOptions)).tools).toHaveLength(4)
    expect(youtubeServer.requests).toHaveLength(2)
    expect(factory.mock.calls.every(([context]) => context.era === protocol)).toBe(true)
    const instances = factory.mock.results
      .filter((result) => result.type === 'return')
      .map((result) => result.value)
    expect(new Set(instances).size).toBe(factory.mock.calls.length)
    expect(reportError).not.toHaveBeenCalled()
    expect(onServerError).not.toHaveBeenCalled()
  })

  // 本文を送らずに 403 を待つことで，guard が本文読取りより前に動くことを証明する．
  it.each(
    caseRows(cases.rejectsHeadersBeforeBody, {
      host: { host: 'forbidden.example' },
      origin: { origin: 'https://forbidden.example' },
    }),
  )('$name', async ({ data: headers }) => {
    const handle = await start()
    let outgoing!: ClientRequest
    const received = new Promise<IncomingMessage>((resolve, reject) => {
      outgoing = request(
        endpoint(handle),
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'content-length': '100', ...headers },
        },
        resolve,
      )
      outgoing.on('error', reject)
      requests.push(outgoing)
      outgoing.flushHeaders()
    })
    const response = await received
    expect(response.statusCode).toBe(403)
    expect(outgoing.writableEnded).toBe(false)
    await text(response)
    expect(factory).not.toHaveBeenCalled()
    expect(youtubeServer.requests).toHaveLength(0)
  })

  it.each(
    caseRows(cases.rejectsRouteOrMethod, {
      trailingSlash: {
        path: '/mcp/',
        method: 'POST',
        contentType: 'application/json',
        status: 404,
      },
      legacyGet: { path: '/mcp', method: 'GET', contentType: 'application/json', status: 405 },
      legacyDelete: {
        path: '/mcp',
        method: 'DELETE',
        contentType: 'application/json',
        status: 405,
      },
      contentType: { path: '/mcp', method: 'POST', contentType: 'text/plain', status: 415 },
    }),
  )('$name', async ({ data }) => {
    const handle = await start()
    const response = await fetch(new URL(data.path, endpoint(handle)), {
      method: data.method,
      headers: { 'content-type': data.contentType },
      ...(data.method === 'POST' ? { body: '{}' } : {}),
    })
    expect(response.status).toBe(data.status)
    await response.text()
    expect(youtubeServer.requests).toHaveLength(0)
  })

  it(caseTitle(cases.bodyLimit), async () => {
    const handle = await start()
    const response = await fetch(endpoint(handle), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: ' '.repeat(4 * 1024 * 1024 + 1),
    })
    expect(response.status).toBe(413)
    await response.text()
    expect(factory).not.toHaveBeenCalled()
    expect(youtubeServer.requests).toHaveLength(0)
  })

  // 上流に届いた順序を Promise で固定し，一方の実接続だけを切断する．
  it.each(caseRows(cases.isolatedDisconnect, protocols))('$name', async ({ data: protocol }) => {
    const handle = await start()
    const first = await connect(handle, protocol)
    const second = await connect(handle, protocol)
    let markFirstStarted!: (response: ServerResponse) => void
    let markSecondStarted!: (entry: { request: IncomingMessage; response: ServerResponse }) => void
    let markFirstClosed!: () => void
    const firstStarted = new Promise<ServerResponse>((resolve) => {
      markFirstStarted = resolve
    })
    const secondStarted = new Promise<{ request: IncomingMessage; response: ServerResponse }>(
      (resolve) => {
        markSecondStarted = resolve
      },
    )
    const firstClosed = new Promise<void>((resolve) => {
      markFirstClosed = resolve
    })
    handleYoutubeRequest
      .mockImplementationOnce((_request, response) => {
        response.once('close', markFirstClosed)
        markFirstStarted(response)
      })
      .mockImplementationOnce((request, response) => {
        markSecondStarted({ request, response })
      })

    const firstPending = callVideo(first)
    const firstResponse = await firstStarted
    const secondPending = callVideo(second)
    const secondEntry = await secondStarted
    await first.close()
    await firstClosed
    await expect(firstPending).rejects.toBeDefined()

    expect(firstResponse.destroyed).toBe(true)
    expect(secondEntry.response.destroyed).toBe(false)
    respondWithYoutubeVideo(secondEntry.request, secondEntry.response)
    expect((await secondPending).isError).toBe(false)
    expect((await second.listTools(undefined, requestOptions)).tools).toHaveLength(4)
    expect(youtubeServer.requests).toHaveLength(2)
    expect(lifecycle.stopping).toBe(false)
    expect(onServerError).not.toHaveBeenCalled()
  })

  // modern と legacy の両方で，待受終了と Tool の中止を並行して開始する．
  it.each(caseRows(cases.shutdownCancellation, protocols))('$name', async ({ data: protocol }) => {
    const handle = await start()
    const client = await connect(handle, protocol)
    let markStarted!: () => void
    let markClosed!: () => void
    const started = new Promise<void>((resolve) => {
      markStarted = resolve
    })
    const closed = new Promise<void>((resolve) => {
      markClosed = resolve
    })
    handleYoutubeRequest.mockImplementation((_request, response) => {
      response.once('close', markClosed)
      markStarted()
    })
    const pending = callVideo(client)
    await started

    const closing = handle.close()
    const pendingLifecycle = lifecycle.close()
    expect(handle.close()).toBe(closing)
    await Promise.all([closing, pendingLifecycle, closed])
    await expect(pending).rejects.toBeDefined()
    expect(youtubeServer.requests).toHaveLength(1)
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'cancelled',
      durationMs: expect.any(Number) as unknown,
    })
    expect(onServerError).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.occupiedPort), async () => {
    const port = Number(new URL(youtubeServer.rootUrl).port)
    await expect(
      startHttpServer(
        factory,
        { ...config, port },
        {
          shutdownSignal: new AbortController().signal,
          reportError,
          onServerError,
        },
      ),
    ).rejects.toMatchObject({ code: 'EADDRINUSE' })
    expect(factory).not.toHaveBeenCalled()
    expect(onServerError).not.toHaveBeenCalled()
    // 元の待受が終了させられていないことも，実 HTTP の応答で確認する．
    const response = await fetch(youtubeServer.rootUrl)
    expect(response.status).toBe(400)
    await response.text()
  })

  it(caseTitle(cases.abortedBeforeStart), async () => {
    const listen = vi.spyOn(Server.prototype, 'listen')
    const controller = new AbortController()
    const reason = new Error('Shutdown before startup')
    controller.abort(reason)
    await expect(start(controller.signal)).rejects.toBe(reason)
    expect(listen).not.toHaveBeenCalled()
    expect(factory).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.abortedDuringStart), async () => {
    // Node の公開 listen を観測し，待受 socket が残らないことを実 Server で確認する．
    const listen = vi.spyOn(Server.prototype, 'listen')
    const controller = new AbortController()
    const pending = start(controller.signal)
    const result = listen.mock.results[0]
    if (result?.type !== 'return') {
      throw new Error('Expected Node listen to start.')
    }
    const server = result.value
    const closed = once(server, 'close')
    const reason = new Error('Shutdown during startup')
    controller.abort(reason)
    await expect(pending).rejects.toMatchObject({ name: 'AbortError', cause: reason })
    await closed
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(server.listening).toBe(false)
    expect(server.address()).toBeNull()
    expect(factory).not.toHaveBeenCalled()
    expect(onServerError).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.stoppedDispatch), async () => {
    const controller = new AbortController()
    const handle = await start(controller.signal)
    controller.abort()
    const response = await fetch(endpoint(handle), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    })
    expect(response.status).toBe(503)
    expect(response.headers.get('connection')).toBe('close')
    await response.text()
    expect(factory).not.toHaveBeenCalled()
    expect(youtubeServer.requests).toHaveLength(0)
    await handle.close()
  })

  it(caseTitle(cases.forceClose), async () => {
    const listen = vi.spyOn(Server.prototype, 'listen')
    const handle = await start()
    const result = listen.mock.results[0]
    if (result?.type !== 'return') {
      throw new Error('Expected Node listen to start.')
    }
    const accepted = once(result.value, 'request')
    const outgoing = request(endpoint(handle), {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': '100' },
    })
    requests.push(outgoing)
    // 強制切断時の ECONNRESET は期待する結果なので，未処理 error にしない．
    outgoing.on('error', () => {})
    const closed = new Promise<void>((resolve) => outgoing.once('close', resolve))
    outgoing.flushHeaders()
    await accepted

    handle.forceClose()
    handle.forceClose()
    await Promise.all([closed, handle.close()])
    expect(outgoing.destroyed).toBe(true)
    expect(factory).not.toHaveBeenCalled()
    expect(youtubeServer.requests).toHaveLength(0)
    expect(onServerError).not.toHaveBeenCalled()
  })
})
