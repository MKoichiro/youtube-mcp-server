import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerListPlaylistItems } from '#src/tools/listPlaylistItems/registerListPlaylistItems'
import { listPlaylistItemsOutputSchema } from '#src/tools/listPlaylistItems/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchPlaylistItemsPage } from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerListPlaylistItemsSuite } from '#test/cases/integration/tools/listPlaylistItems/registerListPlaylistItems'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/playlists/fetchPlaylistPages')

const cases = registerListPlaylistItemsSuite.cases
const name = 'list-playlist-items'
const playlistId = 'PL-123'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const fetchPage = vi.mocked(fetchPlaylistItemsPage)
const runTool = vi.fn<RunTool>()
const empty = { items: [], nextPageToken: null }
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
  client = new Client({ name: 'playlist-items-registration-test', version: '1.0.0' })
  registerListPlaylistItems(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerListPlaylistItems', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    expect(tool).toMatchObject({
      name,
      title: 'List YouTube playlist items',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['playlist'] },
        properties: {
          playlist: { type: 'string' },
          pageSize: { type: 'integer', minimum: 1, maximum: 50 },
          cursor: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        required: ['playlistId', 'items', 'nextCursor'],
        properties: {
          playlistId: { type: 'string' },
          items: { type: 'array', items: { type: 'object', required: ['videoId', 'title'] } },
        },
      },
    })
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual([
      'cursor',
      'pageSize',
      'playlist',
    ])
    expect(tool?.description).toContain('playlist order')
    expect(tool?.description).toContain('accessible to the active channel')
    expect(tool?.description).toContain('playlist ID or YouTube playlist page URL')
    expect(tool?.description).toContain('only the previous nextCursor')
    expect(tool?.description).toContain('nextCursor is null')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.pages, {
      id: playlistId,
      url: `https://www.youtube.com/playlist?list=${playlistId}&si=share`,
    }),
  )('$name', async ({ data: playlist }) => {
    const video = { videoId: YTF.VIDEO_ID.DEFAULT, title: 'Example' }
    const firstRows = [video, { videoId: null, title: 'Title only' }, video]
    const lastRows = [{ videoId: null, title: null }]
    fetchPage
      .mockResolvedValueOnce(success({ items: firstRows, nextPageToken: 'next-page' }))
      .mockResolvedValueOnce(success({ items: lastRows, nextPageToken: null }))

    const first = await client.callTool({ name, arguments: { playlist, pageSize: 3 } })
    const firstPage = listPlaylistItemsOutputSchema.parse(first.structuredContent)
    assert(typeof firstPage.nextCursor === 'string')
    expect(firstPage).toMatchObject({ playlistId, items: firstRows })
    expect(first).toMatchObject({
      isError: false,
      content: [{ type: 'text', text: JSON.stringify(firstPage) }],
    })
    const last = await client.callTool({ name, arguments: { cursor: firstPage.nextCursor } })
    const lastPage = { playlistId, items: lastRows, nextCursor: null }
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
      expect(fetchPage.mock.calls[index]?.[1]).toBe(youtubeClient)
      expect(fetchPage.mock.calls[index]?.[2]).toBe(signal)
    }
    expect(fetchPage.mock.calls.map(([request]) => request)).toEqual([
      { playlistId, pageSize: 3 },
      { playlistId, pageSize: 3, pageToken: 'next-page' },
    ])
  })

  it.each(
    caseRows(cases.invalidInput, {
      missing: {},
      sizeAlone: { pageSize: 2 },
      playlistAndCursor: { playlist: playlistId, cursor: 'previous-page' },
      sizeAndCursor: { pageSize: 2, cursor: 'previous-page' },
      size: { playlist: playlistId, pageSize: 51 },
      extra: { playlist: playlistId, channelId: 'channel-a' },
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
    const request = { name, arguments: { playlist: playlistId } }
    const failed = await client.callTool(request)
    expectMcpErrorContaining(
      failed,
      'Run youtube-mcp-server auth login --client-file <path>. [3201]',
    )
    expect(fetchPage).not.toHaveBeenCalled()
    const retried = await client.callTool(request)
    expect(retried).toMatchObject({
      isError: false,
      structuredContent: { playlistId, items: [], nextCursor: null },
    })
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { playlistId, pageSize: 50 },
      youtubeClient,
      expect.any(AbortSignal),
    )
  })

  it(caseTitle(cases.unavailable), async () => {
    fetchPage.mockResolvedValueOnce(
      failure(EN.PLAYLIST_UNAVAILABLE, { params: { httpStatus: 403 } }),
    )
    const response = await client.callTool({ name, arguments: { playlist: playlistId } })
    const message = expectMcpErrorContaining(response, 'The requested playlist is unavailable.')
    expect(message).toContain('[3206]')
  })

  it(caseTitle(cases.invalidOutput), async () => {
    const item = { videoId: null, title: null, playlistId }
    fetchPage.mockResolvedValueOnce(success({ items: [item], nextPageToken: null }))
    const response = await client.callTool({ name, arguments: { playlist: playlistId } })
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
    const pending = client.callTool(
      { name, arguments: { playlist: playlistId } },
      { signal: controller.signal },
    )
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
