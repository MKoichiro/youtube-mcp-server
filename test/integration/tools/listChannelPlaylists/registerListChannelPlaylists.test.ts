import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerListChannelPlaylists } from '#src/tools/listChannelPlaylists/registerListChannelPlaylists'
import { listChannelPlaylistsOutputSchema } from '#src/tools/listChannelPlaylists/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchChannelPlaylistsPage } from '#src/youtubeDataApi/playlists/fetchChannelPlaylistsPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerListChannelPlaylistsSuite } from '#test/cases/integration/tools/listChannelPlaylists/registerListChannelPlaylists'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/channels/fetchChannelIdForHandle')
vi.mock('#src/youtubeDataApi/playlists/fetchChannelPlaylistsPage')

const cases = registerListChannelPlaylistsSuite.cases
const name = 'list-channel-playlists'
const channelId = 'UCabcdefghijklmnopqrstuv'
const apiKeyClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const lookup = vi.mocked(fetchChannelIdForHandle)
const fetchPage = vi.mocked(fetchChannelPlaylistsPage)
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  vi.resetAllMocks()
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'channel-playlists-registration-test', version: '1.0.0' })
  registerListChannelPlaylists(server, apiKeyClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerListChannelPlaylists', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    expect(tools[0]).toMatchObject({
      name,
      title: 'List public playlists for a YouTube channel',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          channel: { type: 'string' },
          pageSize: { type: 'integer', minimum: 1, maximum: 50 },
          cursor: { type: 'string', minLength: 1 },
        },
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['channel'] },
      },
      outputSchema: {
        type: 'object',
        required: ['channelId', 'playlists', 'nextCursor'],
        properties: {
          playlists: {
            type: 'array',
            items: { type: 'object', required: ['playlistId', 'title', 'itemCount'] },
          },
        },
      },
    })
    expect(tools[0]?.description).toContain('without Google login')
    expect(tools[0]?.description).toContain('list-playlist-items')
    expect(runTool).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pages), async () => {
    const playlists = [{ playlistId: 'PL-study', title: 'Study', itemCount: 0 }]
    lookup.mockResolvedValueOnce(success(channelId))
    fetchPage
      .mockResolvedValueOnce(success({ playlists: [], nextPageToken: 'next-page' }))
      .mockResolvedValueOnce(success({ playlists, nextPageToken: null }))

    const first = await client.callTool({ name, arguments: { channel: '@study', pageSize: 1 } })
    const firstPage = listChannelPlaylistsOutputSchema.parse(first.structuredContent)
    assert(typeof firstPage.nextCursor === 'string')
    expect(firstPage).toMatchObject({ channelId, playlists: [] })
    expect(first).toMatchObject({
      isError: false,
      content: [{ type: 'text', text: JSON.stringify(firstPage) }],
    })
    expect(fetchPage).toHaveBeenCalledTimes(1)
    const last = await client.callTool({ name, arguments: { cursor: firstPage.nextCursor } })
    const lastPage = { channelId, playlists, nextCursor: null }
    expect(last).toMatchObject({
      isError: false,
      structuredContent: lastPage,
      content: [{ type: 'text', text: JSON.stringify(lastPage) }],
    })
    expect(runTool).toHaveBeenCalledTimes(2)
    for (const [toolName, signal] of runTool.mock.calls) {
      expect(toolName).toBe(name)
      expect(signal).toBeInstanceOf(AbortSignal)
    }
    const firstSignal = runTool.mock.calls[0]![1]
    const lastSignal = runTool.mock.calls[1]![1]
    expect(lookup).toHaveBeenCalledExactlyOnceWith('@study', apiKeyClient, 'api-key', firstSignal)
    expect(fetchPage.mock.calls).toStrictEqual([
      [{ channelId, pageSize: 1 }, apiKeyClient, firstSignal],
      [{ channelId, pageSize: 1, pageToken: 'next-page' }, apiKeyClient, lastSignal],
    ])
  })

  it.each(
    caseRows(cases.invalidInput, {
      missing: {},
      sizeOnly: { pageSize: 1 },
      mixed: { channel: channelId, cursor: 'previous-page' },
      cursorSize: { cursor: 'previous-page', pageSize: 1 },
      emptyCursor: { cursor: '' },
      size: { channel: channelId, pageSize: 51 },
      extra: { channel: channelId, playlist: 'PL-study' },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.unavailable), async () => {
    lookup.mockResolvedValueOnce(
      failure(EN.PUBLIC_CHANNEL_UNAVAILABLE, {
        params: { reason: 'Channel not found. Check the channel ID, handle, or URL' },
      }),
    )
    const response = await client.callTool({ name, arguments: { channel: '@missing' } })
    expectMcpErrorContaining(response, '[3235]')
    expect(runTool).toHaveBeenCalledTimes(1)
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidOutput), async () => {
    fetchPage.mockResolvedValueOnce(
      success({
        playlists: [{ playlistId: 'PL-study', title: 'Study', itemCount: -1 }],
        nextPageToken: null,
      }),
    )
    const response = await client.callTool({ name, arguments: { channel: channelId } })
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
        return success({ playlists: [], nextPageToken: null })
      })
    })
    const controller = new AbortController()
    const pending = client.callTool(
      { name, arguments: { channel: channelId } },
      { signal: controller.signal },
    )
    const rejected = expect(pending).rejects.toBeDefined()
    try {
      const signal = await started
      expect(runTool.mock.calls[0]?.[1]).toBe(signal)
      expect(signal.aborted).toBe(false)
      controller.abort()
      await rejected
      await vi.waitFor(() => expect(signal.aborted).toBe(true))
    } finally {
      finish()
    }
  })
})
