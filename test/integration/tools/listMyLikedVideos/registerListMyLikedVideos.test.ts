import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerListMyLikedVideos } from '#src/tools/listMyLikedVideos/registerListMyLikedVideos'
import { playlistItemsPageSchema } from '#src/tools/playlistPagination/playlistItemsPageSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { caseTitle } from '#test/cases/helpers'
import { registerListMyLikedVideosSuite } from '#test/cases/integration/tools/listMyLikedVideos/registerListMyLikedVideos'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerListMyLikedVideosSuite.cases
const name = 'list-my-liked-videos'
const channelId = 'UC-active'
const playlistId = 'LL-first'
const videoId = YTF.VIDEO_ID.DEFAULT
const channel = { id: channelId, contentDetails: { relatedPlaylists: { likes: playlistId } } }
const sendToGoogle = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = sendToGoogle
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn(() => Promise.resolve(success(undefined)))
const activeChannel = success({ channelId, youtubeClient, confirmStillActive })
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  vi.resetAllMocks()
  getActiveChannelClient.mockResolvedValue(
    failure(EN.AUTH_CONNECTION_REQUIRED, {
      params: { loginCommand: 'auth login --client-file <path>' },
    }),
  )
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'liked-videos-registration-test', version: '1.0.0' })
  registerListMyLikedVideos(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerListMyLikedVideos', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    expect(tool).toMatchObject({
      name,
      title: 'List my liked YouTube videos',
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
        required: ['playlistId', 'items', 'nextCursor'],
        properties: {
          items: { type: 'array', items: { type: 'object', required: ['videoId', 'title'] } },
        },
      },
    })
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual(['cursor', 'pageSize'])
    expect(tool?.description).toContain('selected YouTube channel')
    expect(tool?.description).toContain('only the previous nextCursor')
    expect(tool?.description).toContain('A null nextCursor marks the end of the API results.')
    expect(tool?.description).toContain('YouTube may show additional liked videos.')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pages), async () => {
    getActiveChannelClient.mockResolvedValue(activeChannel)
    sendToGoogle
      .mockResolvedValueOnce(Response.json({ items: [channel] }))
      .mockResolvedValueOnce(
        Response.json({
          items: [
            { id: 'liked-one', snippet: { position: 0, title: 'First', resourceId: { videoId } } },
          ],
          nextPageToken: 'page-2',
        }),
      )
      .mockResolvedValueOnce(Response.json({ items: [channel] }))
      .mockResolvedValueOnce(
        Response.json({ items: [{ id: 'liked-two', snippet: { position: 1 } }] }),
      )

    const first = await client.callTool({ name, arguments: { pageSize: 1 } })
    const firstPage = playlistItemsPageSchema.parse(first.structuredContent)
    assert(typeof firstPage.nextCursor === 'string')
    // Compare the wire value with the cursor format already published in v1.1.0.
    const legacyCursor = Buffer.from(
      JSON.stringify({
        version: 1,
        channelId,
        pageSize: 1,
        pageToken: 'page-2',
        tool: name,
        playlistId,
      }),
    ).toString('base64url')
    expect(first.structuredContent).toStrictEqual({
      playlistId,
      items: [{ videoId, title: 'First' }],
      nextCursor: legacyCursor,
    })
    expect(first.isError).toBe(false)
    expect(first.content).toStrictEqual([
      { type: 'text', text: JSON.stringify(first.structuredContent) },
    ])

    const last = await client.callTool({ name, arguments: { cursor: firstPage.nextCursor } })
    const lastPage = { playlistId, items: [{ videoId: null, title: null }], nextCursor: null }
    expect(last.structuredContent).toStrictEqual(lastPage)
    expect(last.isError).toBe(false)
    expect(last.content).toStrictEqual([
      { type: 'text', text: JSON.stringify(last.structuredContent) },
    ])
    expect(runTool).toHaveBeenCalledTimes(2)
    for (const [index, [toolName, signal]] of runTool.mock.calls.entries()) {
      expect(toolName).toBe(name)
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(getActiveChannelClient.mock.calls[index]).toEqual(['read', signal])
    }
    expect(confirmStillActive).toHaveBeenCalledTimes(2)
    const urls = sendToGoogle.mock.calls.map(
      ([input]) => new URL(input instanceof Request ? input.url : input),
    )
    expect(urls.map((url) => url.pathname)).toEqual([
      '/youtube/v3/channels',
      '/youtube/v3/playlistItems',
      '/youtube/v3/channels',
      '/youtube/v3/playlistItems',
    ])
    expect(urls[1]?.searchParams.get('pageToken')).toBeNull()
    expect(urls[3]?.searchParams.get('pageToken')).toBe('page-2')
  })

  it(caseTitle(cases.invalidInput), async () => {
    const response = await client.callTool({ name, arguments: { pageSize: 1, cursor: 'page-2' } })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorization), async () => {
    const denied = await client.callTool({ name, arguments: {} })
    expectMcpErrorContaining(
      denied,
      'Run youtube-mcp-server auth login --client-file <path>. [3201]',
    )
    expect(sendToGoogle).not.toHaveBeenCalled()

    getActiveChannelClient.mockResolvedValue(activeChannel)
    sendToGoogle
      .mockResolvedValueOnce(Response.json({ items: [channel] }))
      .mockResolvedValueOnce(Response.json({ items: [] }))
    const result = await client.callTool({ name, arguments: {} })
    expect(result).toMatchObject({
      isError: false,
      structuredContent: { playlistId, items: [], nextCursor: null },
    })
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
    expect(sendToGoogle).toHaveBeenCalledTimes(2)
  })
})
