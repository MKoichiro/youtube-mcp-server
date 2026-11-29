import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerListMyPlaylists } from '#src/tools/listMyPlaylists/registerListMyPlaylists'
import { listMyPlaylistsOutputSchema } from '#src/tools/listMyPlaylists/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchMyPlaylistsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerListMyPlaylistsSuite } from '#test/cases/integration/tools/listMyPlaylists/registerListMyPlaylists'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistPages')

const cases = registerListMyPlaylistsSuite.cases
const name = 'list-my-playlists'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const fetchPage = vi.mocked(fetchMyPlaylistsPage)
const runTool = vi.fn<RunTool>()
const empty = { playlists: [], nextPageToken: null }
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  vi.resetAllMocks()
  getActiveChannelClient.mockResolvedValue(
    success({
      channelId: 'channel-a',
      youtubeClient,
      confirmStillActive: () => Promise.resolve(success(undefined)),
    }),
  )
  fetchPage.mockResolvedValue(success(empty))
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'playlist-registration-test', version: '1.0.0' })
  registerListMyPlaylists(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerListMyPlaylists', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    expect(tool).toMatchObject({
      name,
      title: 'List my YouTube playlists',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        maxProperties: 1,
        properties: {
          pageSize: { type: 'integer', minimum: 1, maximum: 50 },
          cursor: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['playlists', 'nextCursor'],
        properties: {
          playlists: {
            type: 'array',
            items: { type: 'object', required: ['playlistId', 'title', 'itemCount'] },
          },
        },
      },
    })
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual(['cursor', 'pageSize'])
    expect(tool?.description).toContain('active YouTube channel')
    expect(tool?.description).toContain('including private playlists')
    expect(tool?.description).toContain('only the previous nextCursor')
    expect(tool?.description).toContain('nextCursor is null')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pages), async () => {
    const firstRows = [{ playlistId: 'PL-a', title: 'First', itemCount: 0 }]
    const lastRows = [{ playlistId: 'PL-b', title: 'Second', itemCount: null }]
    fetchPage
      .mockResolvedValueOnce(success({ playlists: firstRows, nextPageToken: 'next-page' }))
      .mockResolvedValueOnce(success({ playlists: lastRows, nextPageToken: null }))

    const first = await client.callTool({ name, arguments: { pageSize: 1 } })
    const firstPage = listMyPlaylistsOutputSchema.parse(first.structuredContent)
    assert(typeof firstPage.nextCursor === 'string')
    expect(firstPage.playlists).toEqual(firstRows)
    expect(first).toMatchObject({
      isError: false,
      content: [{ type: 'text', text: JSON.stringify(firstPage) }],
    })
    const last = await client.callTool({ name, arguments: { cursor: firstPage.nextCursor } })
    const lastPage = { playlists: lastRows, nextCursor: null }
    expect(last).toMatchObject({
      isError: false,
      structuredContent: lastPage,
      content: [{ type: 'text', text: JSON.stringify(lastPage) }],
    })
    expect(runTool).toHaveBeenCalledTimes(2)
    for (const [index, [toolName, signal]] of runTool.mock.calls.entries()) {
      expect(toolName).toBe(name)
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(getActiveChannelClient.mock.calls[index]?.[0]).toBe('read')
      expect(getActiveChannelClient.mock.calls[index]?.[1]).toBe(signal)
      expect(fetchPage.mock.calls[index]?.[2]).toBe(signal)
    }
    expect(fetchPage.mock.calls.map(([request]) => request)).toEqual([
      { pageSize: 1 },
      { pageSize: 1, pageToken: 'next-page' },
    ])
  })

  it.each(
    caseRows(cases.invalidInput, {
      both: { pageSize: 1, cursor: 'previous-page' },
      size: { pageSize: 51 },
      cursor: { cursor: 1 },
      extra: { channelId: 'channel-a' },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.reconnect), async () => {
    getActiveChannelClient.mockResolvedValueOnce(
      failure(EN.AUTH_CONNECTION_REQUIRED, {
        params: { loginCommand: 'auth login --client-file <path>' },
      }),
    )
    const failureResponse = await client.callTool({ name, arguments: {} })
    expectMcpErrorContaining(
      failureResponse,
      'Run youtube-mcp-server auth login --client-file <path>. [3201]',
    )
    expect(fetchPage).not.toHaveBeenCalled()
    const successResponse = await client.callTool({ name, arguments: {} })
    expect(successResponse).toMatchObject({
      isError: false,
      structuredContent: { playlists: [], nextCursor: null },
    })
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { pageSize: 50 },
      youtubeClient,
      expect.any(AbortSignal),
    )
  })

  it(caseTitle(cases.invalidOutput), async () => {
    fetchPage.mockResolvedValueOnce(
      success({
        playlists: [{ playlistId: 'PL-a', title: 'Invalid', itemCount: -1 }],
        nextPageToken: null,
      }),
    )
    const response = await client.callTool({ name, arguments: {} })
    expectMcpErrorContaining(response, 'Output validation error:')
  })

  it(caseTitle(cases.cancellation), async () => {
    let finish!: () => void
    const pendingFetch = new Promise<void>((resolve) => {
      finish = resolve
    })
    const started = new Promise<AbortSignal>((resolve) => {
      fetchPage.mockImplementationOnce(async (_request, _client, signal) => {
        resolve(signal)
        await pendingFetch
        return success(empty)
      })
    })
    const controller = new AbortController()
    const pending = client.callTool({ name, arguments: {} }, { signal: controller.signal })
    const rejected = expect(pending).rejects.toBeDefined()
    try {
      const signal = await started
      expect(runTool.mock.calls[0]?.[1]).toBe(signal)
      expect(getActiveChannelClient.mock.calls[0]?.[0]).toBe('read')
      expect(getActiveChannelClient.mock.calls[0]?.[1]).toBe(signal)
      expect(signal.aborted).toBe(false)
      controller.abort()
      await rejected
      await vi.waitFor(() => expect(signal.aborted).toBe(true))
    } finally {
      finish()
    }
  })
})
