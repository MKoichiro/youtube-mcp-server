import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { type McpServerFactory, Server } from '@modelcontextprotocol/server'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle } from '#src/server/lifecycle'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { createRoutedMcpHttpHandler } from '#src/transport/createRoutedMcpHttpHandler'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createRoutedMcpHttpHandlerSuite } from '#test/cases/integration/transport/createRoutedMcpHttpHandler'
import { YTF } from '#test/fixtures/youtube'

const cases = createRoutedMcpHttpHandlerSuite.cases
const endpoint = new URL('http://localhost/mcp')
const identity = { name: 'test', version: '1.0.0' }
const legacyVersion = '2025-11-25'
const modernVersion = '2026-07-28'
const bodyLimit = 4096
const initialize = {
  jsonrpc: '2.0',
  id: 0,
  method: 'initialize',
  params: { protocolVersion: legacyVersion, capabilities: {}, clientInfo: identity },
}
const reportError = vi.fn()
const factory = vi.fn<McpServerFactory>()
let handler: ReturnType<typeof createRoutedMcpHttpHandler>

/**
 * @param body - Raw JSON text sent by the simulated HTTP client.
 * @param headers - Additional headers for protocol selection or session dispatch.
 * @returns A POST request with the SDK's accepted media types.
 */
const post = (body: string, headers: Record<string, string> = {}): Request =>
  new Request(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...headers,
    },
    body,
  })

/**
 * @param request - Initial request for a fresh legacy session.
 * @returns The issued session ID after reading the successful handshake response.
 */
const initializeSession = async (request = post(JSON.stringify(initialize))): Promise<string> => {
  const response = await handler.fetch(request)
  expect(response.status).toBe(200)
  const sessionId = response.headers.get('mcp-session-id')
  assert.isNotNull(sessionId)
  expect(await response.text()).toContain(legacyVersion)
  return sessionId
}

beforeEach(() => {
  reportError.mockReset()
  factory.mockReset().mockImplementation(() => new Server(identity))
  handler = createRoutedMcpHttpHandler(factory, bodyLimit, reportError)
})

afterEach(async () => {
  await handler.close()
})

describe('createRoutedMcpHttpHandler', () => {
  it.each(caseRows(cases.discovery, { legacy: legacyVersion, modern: modernVersion } as const))(
    '$name',
    async ({ data: version }) => {
      const lifecycle = createMcpServerLifecycle(reportError)
      const dependencies = createToolDependencies(
        { youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY), videoAnalysis: null },
        (cleanup) => lifecycle.trackCleanup(cleanup),
      )
      factory.mockImplementation(() => createMcpServer(dependencies, lifecycle, reportError))
      const legacy = version === legacyVersion
      const client = new Client(identity, {
        versionNegotiation: { mode: legacy ? 'legacy' : { pin: version } },
      })
      const transport = new StreamableHTTPClientTransport(endpoint, {
        fetch: (url, init) => handler.fetch(new Request(url, init)),
      })
      try {
        await client.connect(transport, { timeout: 3000 })
        const { tools } = await client.listTools(undefined, { timeout: 3000 })
        expect(tools.map((tool) => tool.name).sort()).toEqual([
          'add-videos-to-playlist',
          'analyze-video',
          'create-playlist',
          'delete-playlist',
          'get-video-info',
          'get-video-transcript',
          'list-channel-playlists',
          'list-comment-replies',
          'list-comment-threads',
          'list-my-liked-videos',
          'list-my-playlists',
          'list-playlist-items',
          'move-playlist-item',
          'remove-videos-from-playlist',
          'search-youtube',
          'update-playlist',
        ])
        expect(transport.protocolVersion).toBe(version)
        if (legacy) {
          const id = transport.sessionId
          assert.isString(id)
          await transport.terminateSession()
          const stale = await handler.fetch(
            new Request(endpoint, { method: 'DELETE', headers: { 'mcp-session-id': id } }),
          )
          expect(stale.status).toBe(404)
          expect(await stale.json()).toMatchObject({ id: null, error: { code: -32001 } })
        } else {
          expect(transport.sessionId).toBeUndefined()
        }
        expect(reportError).not.toHaveBeenCalled()
      } finally {
        await client.close()
        await lifecycle.close()
      }
    },
  )

  it.each(
    caseRows(cases.rejection, {
      missing: {
        request: () => new Request(endpoint, { method: 'DELETE' }),
        status: 400,
        code: -32000,
        id: null,
      },
      json: { request: () => post('{'), status: 400, code: -32700, id: null },
      media: {
        request: () => post('{', { 'content-type': 'text/plain' }),
        status: 415,
        code: -32000,
        id: null,
      },
      modern: {
        request: () =>
          post(JSON.stringify({ jsonrpc: '2.0', id: 19, method: 'tools/list' }), {
            'mcp-protocol-version': modernVersion,
            'mcp-session-id': 'unknown',
          }),
        status: 400,
        code: -32602,
        id: 19,
      },
      mixed: {
        request: () =>
          post(JSON.stringify([initialize, { jsonrpc: '2.0', id: 19, method: 'ping' }])),
        status: 400,
        code: -32600,
        id: null,
      },
      params: {
        request: () => post(JSON.stringify({ ...initialize, params: {} })),
        status: 400,
        code: -32602,
        id: 0,
      },
    }),
  )('$name', async ({ data }) => {
    const response = await handler.fetch(data.request())
    expect(response.status).toBe(data.status)
    expect(await response.json()).toMatchObject({
      jsonrpc: '2.0',
      id: data.id,
      error: { code: data.code },
    })
    expect(factory).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.bodyBoundary), async () => {
    const batch = JSON.stringify([
      {
        ...initialize,
        params: { ...initialize.params, clientInfo: { ...identity, name: '試験' } },
      },
    ])
    const body = batch + ' '.repeat(bodyLimit - Buffer.byteLength(batch))
    await initializeSession(post(body))
    const tooLarge = await handler.fetch(post(body + ' '))
    expect(tooLarge.status).toBe(413)
    expect(await tooLarge.json()).toMatchObject({ id: null, error: { code: -32000 } })
    expect(factory).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.parsedBody), async () => {
    const request = post('invalid')
    await request.text()
    const authInfo = { token: 'test', clientId: 'test', scopes: [] }
    const response = await handler.fetch(request, { authInfo, parsedBody: initialize })
    expect(response.status).toBe(200)
    expect(await response.text()).toContain(legacyVersion)
    expect(factory).toHaveBeenCalledExactlyOnceWith({
      era: 'legacy',
      requestInfo: request,
      authInfo,
    })
  })

  it(caseTitle(cases.factoryFailure), async () => {
    const error = new Error('private test message')
    factory.mockRejectedValueOnce(error)
    const response = await handler.fetch(post(JSON.stringify(initialize)))
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({
      jsonrpc: '2.0',
      id: 0,
      error: { code: -32603, message: 'Internal server error' },
    })
    expect(reportError).toHaveBeenCalledExactlyOnceWith(error)
    await initializeSession()
  })

  it(caseTitle(cases.cancellation), async () => {
    let release!: () => void
    const waiting = new Promise<void>((resolve) => {
      release = resolve
    })
    const signals: AbortSignal[] = []
    factory.mockImplementation(() => {
      const server = new Server(identity)
      server.setRequestHandler('ping', async (_request, context) => {
        signals.push(context.mcpReq.signal)
        await waiting
        return {}
      })
      return server
    })
    const first = await initializeSession()
    const second = await initializeSession()
    expect(first).not.toBe(second)
    const ping = JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'ping' })
    const firstResponse = await handler.fetch(post(ping, { 'mcp-session-id': first }))
    try {
      await vi.waitFor(() => expect(signals).toHaveLength(1))
      const secondResponse = await handler.fetch(post(ping, { 'mcp-session-id': second }))
      await vi.waitFor(() => expect(signals).toHaveLength(2))
      const cancel = JSON.stringify({
        jsonrpc: '2.0',
        method: 'notifications/cancelled',
        params: { requestId: 7 },
      })
      const response = await handler.fetch(post(cancel, { 'mcp-session-id': first }))
      expect(response.status).toBe(202)
      expect(signals.map((signal) => signal.aborted)).toEqual([true, false])
      release()
      expect(await secondResponse.text()).toContain('"result":{}')
    } finally {
      release()
      await firstResponse.body?.cancel()
    }
  })
})
