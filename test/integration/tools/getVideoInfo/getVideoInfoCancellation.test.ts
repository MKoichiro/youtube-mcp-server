import type { RequestListener, ServerResponse } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { logger } from '#src/logging/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerGetVideoInfo } from '#src/tools/getVideoInfo/registerGetVideoInfo'
import { createToolRunner, type ToolRunner } from '#src/tools/runTool'
import { caseRows } from '#test/cases/helpers'
import { getVideoInfoCancellationSuite } from '#test/cases/integration/tools/getVideoInfo/getVideoInfoCancellation'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer, type YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = getVideoInfoCancellationSuite.cases

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

const handleRequest = vi.fn<RequestListener>()
const pendingCalls: Promise<unknown>[] = []

let client: Client
let server: McpServer
let youtubeServer: YoutubeHttpServer
let waitForTools: ToolRunner['waitForTools']

beforeEach(async () => {
  vi.resetAllMocks()
  youtubeServer = await createYoutubeHttpServer(handleRequest)
  const youtubeClient = youtube({
    version: 'v3',
    auth: YTF.API_KEY.DUMMY,
    rootUrl: youtubeServer.rootUrl,
  })

  client = new Client({
    name: 'tool-cancellation-test',
    version: '1.0.0',
  })
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  const runner = createToolRunner()
  waitForTools = runner.waitForTools
  registerGetVideoInfo(server, youtubeClient, runner.runTool)

  // Connect the client and server SDKs with an in-memory transport.
  // Use SDK implementations for cancellation notifications and connection closure.
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()

  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  try {
    await Promise.all([client.close(), server.close()])
  } finally {
    try {
      // Release pending HTTP connections and await tool completion even if the test fails.
      await youtubeServer.close()
      await waitForTools()
      await Promise.allSettled(pendingCalls)
    } finally {
      pendingCalls.length = 0
      vi.restoreAllMocks()
    }
  }
})

describe('MCP request cancellation', () => {
  it.each(
    caseRows(cases.propagation, {
      clientAbort: 'abort' as const,
      connectionClose: 'close' as const,
    }),
  )('$name', async ({ data: mode }) => {
    let markClosed!: () => void
    const closed = new Promise<void>((resolve) => {
      markClosed = resolve
    })
    // Cancel after the SDK request reaches the HTTP server and starts waiting for a response.
    // Await close before fixture cleanup to verify cancellation reaches the network connection.
    const started = new Promise<ServerResponse>((resolve) => {
      handleRequest.mockImplementation((_request, response) => {
        response.once('close', () => markClosed())
        resolve(response)
      })
    })

    // A rejected client promise confirms only the client-side outcome.
    // Also await the tool completion log to confirm the server finished.
    const completed = new Promise<void>((resolve) => {
      vi.mocked(logger.info).mockImplementation((event) => {
        if (event === 'tool.completed') {
          resolve()
        }
      })
    })

    const controller = new AbortController()
    const pending = client.callTool(
      {
        name: 'get-video-info',
        arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] },
      },
      { signal: controller.signal },
    )
    pendingCalls.push(pending)
    void pending.catch(() => {})

    // The client SDK names errors independently of application failure categories.
    // Check rejection without relying on AbortError as its name.
    const rejected = expect(pending).rejects.toBeDefined()
    const response = await started

    expect(response.headersSent).toBe(false)
    expect(response.destroyed).toBe(false)

    if (mode === 'abort') {
      controller.abort('private-cancellation-reason')
    } else {
      await client.close()
    }

    await Promise.all([rejected, completed, closed])
    await waitForTools()

    expect(response.destroyed).toBe(true)
    expect(youtubeServer.requests).toHaveLength(1)
    expect(youtubeServer.requests[0]?.url.pathname).toBe('/youtube/v3/videos')
    expect(youtubeServer.requests[0]?.url.searchParams.get('id')).toBe(YTF.VIDEO_ID.DEFAULT)

    // Compare all completion log fields.
    // Check that the record omits cancellation reasons, exceptions and API keys.
    expect(vi.mocked(logger.debug).mock.calls).toEqual([
      ['tool.started'],
      ['youtube.request.started'],
      [
        'youtube.request.completed',
        {
          outcome: 'cancelled',
          durationMs: expect.any(Number) as unknown,
        },
      ],
    ])
    expect(vi.mocked(logger.info).mock.calls).toEqual([
      [
        'tool.completed',
        {
          outcome: 'cancelled',
          durationMs: expect.any(Number) as unknown,
        },
      ],
    ])
    expect(logger.warn).not.toHaveBeenCalled()
    expect(logger.error).not.toHaveBeenCalled()
  })
})
