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
import {
  Client,
  isJSONRPCRequest,
  type RequestOptions,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client'
import type { McpServerFactory } from '@modelcontextprotocol/server'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure } from '#src/result/index'
import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle, type ReportError } from '#src/server/lifecycle'
import { SERVER_INFO } from '#src/serverInfo'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { type HttpServerHandle, startHttpServer } from '#src/transport/http'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { httpTransportSuite } from '#test/cases/integration/transport/http'
import { publishedNames } from '#test/fixtures/publishedTools'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { respondWithYoutubeVideo } from '#test/fixtures/youtubeVideoHttpServer'
import { expectChannelTools } from '#test/helpers/expectChannelTools'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const cases = httpTransportSuite.cases
const protocols = { legacy: 'legacy', modern: 'modern' } as const
const requestOptions = { timeout: 3_000 }
const config = {
  port: 0,
  allowedHostnames: ['127.0.0.1', 'localhost'],
  allowedOriginHostnames: ['localhost'],
}

// Run the tool and SDK and replace only the observer for completion logs.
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
let dependencies: ReturnType<typeof createToolDependencies>
let lifecycle: ReturnType<typeof createMcpServerLifecycle>
let factory: ReturnType<typeof vi.fn<McpServerFactory>>

/**
 * Build the loopback MCP URL for the running server.
 *
 * @param handle - Handle exposing the assigned HTTP port.
 * @returns The URL used by the test client.
 */
const endpoint = (handle: HttpServerHandle): URL => new URL(`http://127.0.0.1:${handle.port}/mcp`)

/**
 * Start an HTTP server and register it for test cleanup.
 *
 * @param signal - Server shutdown signal. Defaults to a fresh signal.
 * @returns The listening server handle.
 * @throws Rejects if startup fails or is canceled.
 */
const start = async (signal = new AbortController().signal): Promise<HttpServerHandle> => {
  const handle = await startHttpServer(factory, config, {
    shutdownSignal: signal,
    reportError,
    onServerError,
  })
  handles.push(handle)
  return handle
}

/**
 * Connect an MCP client using the selected protocol configuration.
 *
 * @param handle - Listening server to connect to.
 * @param protocol - Protocol variant and Origin header behavior to exercise.
 * @returns The connected client.
 * @throws Rejects if the client cannot complete connection within the deadline.
 */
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
    // Exercise legacy requests without Origin and modern requests with an allowed Origin including its port.
    requestInit: protocol === 'modern' ? { headers: { origin: 'http://localhost:4321' } } : {},
  })
  await client.connect(transport, { timeout: 3_000 })
  return client
}

/**
 * Start a video lookup and register the request for cleanup.
 *
 * @param client - Connected MCP client to call the tool.
 * @param options - Per-request timeout and cancellation settings.
 * @returns The original promise for the tool result.
 * @throws Rejects if the MCP request fails.
 */
const callVideo = (
  client: Client,
  options: RequestOptions = requestOptions,
): ReturnType<Client['callTool']> => {
  const pending = client.callTool(
    { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] } },
    options,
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
  dependencies = createToolDependencies({ youtubeClient, videoAnalysis: null }, (cleanup) =>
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
    // Release pending upstream connections and await tool completion even if assertions fail.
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
  // Specify the protocol explicitly and verify the factory's public contract and expected failures on both paths.
  it.each(caseRows(cases.toolContract, protocols))('$name', async ({ data: protocol }) => {
    const readConnectedChannels = vi
      .spyOn(dependencies, 'readConnectedChannels')
      .mockResolvedValue(failure(EN.AUTH_STORE_LOCKED))
    const getActiveChannelClient = vi
      .spyOn(dependencies, 'getActiveChannelClient')
      .mockResolvedValue(
        failure(EN.AUTH_CONNECTION_REQUIRED, {
          params: { loginCommand: 'auth login --client-file <path>' },
        }),
      )
    const handle = await start()
    const client = await connect(handle, protocol)
    const { tools } = await client.listTools(undefined, requestOptions)

    expect(client.getServerVersion()).toEqual({
      name: SERVER_INFO.NAME,
      version: SERVER_INFO.VERSION,
    })
    expect(tools.map((tool) => tool.name).sort()).toEqual(publishedNames)
    expect(tools.find((tool) => tool.name === 'get-video-info')).toMatchObject({
      name: 'get-video-info',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        required: ['videos'],
        properties: { videos: { type: 'array' } },
      },
      // For the older protocol the SDK wraps array output schemas in an object with a result property.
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
    expectChannelTools(tools)
    expect(tools.find((tool) => tool.name === 'search-youtube')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        properties: { q: { type: 'string' }, types: { type: 'array' }, cursor: { type: 'string' } },
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
      },
      outputSchema: { type: 'object', required: ['items', 'regionCode', 'pageInfo', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-my-playlists')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: { properties: { cursor: { type: 'string' }, pageSize: { type: 'integer' } } },
      outputSchema: { type: 'object', required: ['playlists', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-playlist-items')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        properties: {
          playlist: { type: 'string' },
          match: { type: 'array', minItems: 1, maxItems: 10 },
          cursor: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        anyOf: [
          { required: ['playlistId', 'items', 'nextCursor'] },
          { required: ['playlistId', 'items', 'nextCursor', 'inputErrors'] },
        ],
      },
    })
    expect(tools.find((tool) => tool.name === 'list-my-liked-videos')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: { properties: { cursor: { type: 'string' }, pageSize: { type: 'integer' } } },
      outputSchema: { type: 'object', required: ['playlistId', 'items', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'create-playlist')).toMatchObject({
      annotations: { readOnlyHint: false, idempotentHint: false },
      inputSchema: { required: ['title'] },
      outputSchema: {
        type: 'object',
        oneOf: [
          { properties: { status: { const: 'created' } } },
          { properties: { status: { enum: ['notExecuted', 'failed', 'unconfirmed'] } } },
        ],
      },
    })
    expect(tools.find((tool) => tool.name === 'add-videos-to-playlist')).toMatchObject({
      annotations: { readOnlyHint: false, idempotentHint: false },
      inputSchema: { required: ['playlist', 'videos'] },
      outputSchema: {
        type: 'object',
        required: ['playlistId', 'playlistUrl', 'items', 'stopReason'],
      },
    })
    expect(tools.find((tool) => tool.name === 'list-channel-playlists')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['channel'] },
      },
      outputSchema: { type: 'object', required: ['channelId', 'playlists', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-comment-threads')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        oneOf: [{ required: ['video'] }, { required: ['channel'] }, { required: ['cursor'] }],
      },
      outputSchema: { type: 'object', required: ['threads', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-comment-replies')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['parentCommentId'] },
      },
      outputSchema: { type: 'object', required: ['parentCommentId', 'replies', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'analyze-video')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: { type: 'object', required: ['video', 'question'] },
      outputSchema: { type: 'object' },
    })
    const destructive = { readOnlyHint: false, destructiveHint: true }
    expect(tools.find((tool) => tool.name === 'move-playlist-item')).toMatchObject({
      annotations: destructive,
      inputSchema: { required: ['playlist', 'playlistItemId', 'playlistPosition'] },
      outputSchema: {
        type: 'object',
        oneOf: ['moved', 'notExecuted', 'failed', 'unconfirmed'].map((status) => ({
          properties: { status: { const: status } },
        })),
      },
    })
    expect(tools.find((tool) => tool.name === 'remove-videos-from-playlist')).toMatchObject({
      annotations: destructive,
      inputSchema: { required: ['playlist', 'playlistItemIds'] },
      outputSchema: { type: 'object', required: ['playlistId', 'items', 'stopReason'] },
    })
    expect(tools.find((tool) => tool.name === 'update-playlist')).toMatchObject({
      annotations: destructive,
      inputSchema: {
        required: ['playlist'],
        anyOf: ['title', 'description', 'privacyStatus', 'originalLanguage'].map((field) => ({
          required: [field],
        })),
        properties: { originalLanguage: { type: 'string' }, targetLanguage: { type: 'string' } },
      },
      outputSchema: {
        type: 'object',
        oneOf: [
          { properties: { status: { const: 'updated' } } },
          { properties: { status: { enum: ['notExecuted', 'failed'] } } },
          { properties: { status: { const: 'unconfirmed' } } },
        ],
      },
    })
    expect(tools.find((tool) => tool.name === 'delete-playlist')).toMatchObject({
      annotations: destructive,
      inputSchema: { required: ['playlist'], additionalProperties: false },
      outputSchema: {
        type: 'object',
        oneOf: [
          { properties: { status: { const: 'deleted' } } },
          { properties: { status: { enum: ['notExecuted', 'failed'] } } },
          { properties: { status: { const: 'unconfirmed' } } },
        ],
      },
    })
    expect(readConnectedChannels).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expectMcpErrorContaining(
      await client.callTool({ name: 'list-connected-channels', arguments: {} }, requestOptions),
      '[3203]',
    )
    expect(readConnectedChannels).toHaveBeenCalledExactlyOnceWith()
    expect(youtubeServer.requests).toHaveLength(0)

    const creation = await client.callTool(
      { name: 'create-playlist', arguments: { title: 'Review' } },
      requestOptions,
    )
    expect(creation).toMatchObject({
      isError: true,
      structuredContent: {
        status: 'notExecuted',
        playlistId: null,
        playlistUrl: null,
        error: { code: 3201 },
      },
    })
    expect(creation.content).toEqual([
      { type: 'text', text: JSON.stringify(creation.structuredContent) },
    ])
    expect(getActiveChannelClient).toHaveBeenCalledExactlyOnceWith('write', expect.any(AbortSignal))
    expect(youtubeServer.requests).toHaveLength(0)

    const result = await callVideo(client)
    expect(result.isError).toBe(false)
    // Both protocols return the results array as text. Only the structured result's wrapper differs.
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

    const failedLookup = await client.callTool(
      { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.HTTP_403 }] } },
      requestOptions,
    )
    expectMcpErrorContaining(failedLookup, '[3009]')
    const available = await client.listTools(undefined, requestOptions)
    expect(available.tools.map((tool) => tool.name).sort()).toEqual(publishedNames)
    expect(youtubeServer.requests).toHaveLength(2)
    expect(factory.mock.calls.every(([context]) => context.era === protocol)).toBe(true)
    const instances = factory.mock.results
      .filter((result) => result.type === 'return')
      .map((result) => result.value)
    expect(new Set(instances).size).toBe(factory.mock.calls.length)
    expect(reportError).not.toHaveBeenCalled()
    expect(onServerError).not.toHaveBeenCalled()
  })

  // Wait for 403 without sending a body to verify the guard runs before reading it.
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
      legacyGet: {
        path: '/mcp',
        method: 'GET',
        contentType: 'application/json',
        status: 400,
        rpcCode: -32000,
      },
      legacyDelete: {
        path: '/mcp',
        method: 'DELETE',
        contentType: 'application/json',
        status: 400,
        rpcCode: -32000,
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
    if ('rpcCode' in data) {
      expect(await response.json()).toMatchObject({
        jsonrpc: '2.0',
        id: null,
        error: { code: data.rpcCode },
      })
    } else {
      await response.text()
    }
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

  // Use promises to fix upstream arrival order and disconnect just one live connection.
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
    const available = await second.listTools(undefined, requestOptions)
    expect(available.tools.map((tool) => tool.name).sort()).toEqual(publishedNames)
    expect(youtubeServer.requests).toHaveLength(2)
    expect(lifecycle.stopping).toBe(false)
    expect(onServerError).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.isolatedCancellation), async () => {
    const handle = await start()
    const first = await connect(handle, 'legacy')
    const second = await connect(handle, 'legacy')
    const sent = vi.spyOn(StreamableHTTPClientTransport.prototype, 'send')
    const controller = new AbortController()
    handleYoutubeRequest.mockImplementation(() => {})

    const firstPending = callVideo(first, { ...requestOptions, signal: controller.signal })
    await vi.waitFor(() => expect(handleYoutubeRequest).toHaveBeenCalledTimes(1))
    const secondPending = callVideo(second)
    await vi.waitFor(() => expect(handleYoutubeRequest).toHaveBeenCalledTimes(2))
    const callIds = sent.mock.calls.flatMap(([message]) =>
      isJSONRPCRequest(message) && message.method === 'tools/call' ? [message.id] : [],
    )
    expect(callIds).toHaveLength(2)
    expect(callIds[0]).toBe(callIds[1])

    const [firstUpstream, secondUpstream] = handleYoutubeRequest.mock.calls
    assert.isDefined(firstUpstream)
    assert.isDefined(secondUpstream)
    const firstClosed = once(firstUpstream[1], 'close')
    controller.abort()
    await expect(firstPending).rejects.toBeDefined()
    await firstClosed
    expect(sent.mock.calls.map(([message]) => message)).toContainEqual(
      expect.objectContaining({
        method: 'notifications/cancelled',
        params: expect.objectContaining({ requestId: callIds[0] }) as unknown,
      }),
    )
    expect(secondUpstream[1].destroyed).toBe(false)
    respondWithYoutubeVideo(...secondUpstream)
    expect((await secondPending).isError).toBe(false)
    expect(youtubeServer.requests).toHaveLength(2)
  })

  // Start listener shutdown and tool cancellation concurrently for both protocol versions.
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
    // Confirm through an HTTP response that the original listener is still running.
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
    // Observe Node's public listen method and verify the server leaves no listening socket open.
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
    // Handle the expected ECONNRESET event on forced disconnect.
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
