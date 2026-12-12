import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerAddVideosToPlaylist } from '#src/tools/addVideosToPlaylist/registerAddVideosToPlaylist'
import { addVideosToPlaylistOutputSchema } from '#src/tools/addVideosToPlaylist/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { caseTitle } from '#test/cases/helpers'
import { registerAddVideosToPlaylistSuite } from '#test/cases/integration/tools/addVideosToPlaylist/registerAddVideosToPlaylist'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'
import { createVideoUrl } from '#test/helpers/youtube'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerAddVideosToPlaylistSuite.cases
const name = 'add-videos-to-playlist'
const playlistId = 'PL-owned'
const channelId = 'channel-a'
const video = YTF.VIDEO_ID.DEFAULT
const second = YTF.VIDEO_ID.MISSING
const third = YTF.VIDEO_ID.HTTP_403
const sendToGoogle = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = sendToGoogle
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const activeChannel = success({ channelId, youtubeClient, confirmStillActive })
const unlinked = failure(EN.AUTH_CONNECTION_REQUIRED, {
  params: { loginCommand: 'auth login --client-file <path>' },
})
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let server: McpServer
let client: Client

/** @returns A fresh response to the ownership check for the test playlist. */
const owned = () => Response.json({ items: [{ id: playlistId }] })

/**
 * @param status - HTTP rejection status from the YouTube API.
 * @param reason - Google reason used to classify the rejection.
 * @returns A fresh response for a rejected playlist item insert.
 */
const rejection = (status: number, reason: string) =>
  Response.json({ error: { errors: [{ reason }] } }, { status })

/**
 * Calls the registered tool and checks the shared properties of every response that has a result body.
 *
 * @param videos - Original video references in the order supplied by the client.
 * @param isError - Expected MCP status for the entire operation.
 * @param destination - Playlist ID used for the call.
 * @returns The validated public result, after checking it matches the text representation.
 */
const callWithBody = async (videos: string[], isError: boolean, destination = playlistId) => {
  const response = await client.callTool({ name, arguments: { playlist: destination, videos } })
  expect(response.isError).toBe(isError)
  const body = addVideosToPlaylistOutputSchema.parse(response.structuredContent)
  expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(body) }])
  expect(body.playlistId).toBe(destination)
  expect(body.playlistUrl).toBe(`https://www.youtube.com/playlist?list=${destination}`)
  expect(body.items.map((item) => item.input)).toEqual(videos)
  return body
}

/**
 * Checks every POST performed by the real YouTube SDK, including its order and destination.
 *
 * @param videos - Normalized IDs expected to reach YouTube in this test.
 * @param destination - ID expected in each insert body.
 * @returns No value.
 */
const expectInserts = (videos: string[], destination = playlistId): void => {
  const bodies = sendToGoogle.mock.calls
    .filter(([, options]) => options?.method === 'POST')
    .map(([input, options]) => {
      expect(new URL(input instanceof Request ? input.url : input).pathname).toBe(
        '/youtube/v3/playlistItems',
      )
      assert(typeof options?.body === 'string')
      return JSON.parse(options.body) as unknown
    })
  expect(bodies).toStrictEqual(
    videos.map((videoId) => ({
      snippet: { playlistId: destination, resourceId: { kind: 'youtube#video', videoId } },
    })),
  )
}

beforeEach(async () => {
  vi.resetAllMocks()
  confirmStillActive.mockResolvedValue(success(undefined))
  getActiveChannelClient.mockResolvedValue(activeChannel)
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'playlist-addition-registration-test', version: '1.0.0' })
  registerAddVideosToPlaylist(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerAddVideosToPlaylist', () => {
  it(caseTitle(cases.definition), async () => {
    getActiveChannelClient.mockResolvedValue(unlinked)
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    expect(tool).toMatchObject({
      name,
      title: 'Add videos to a YouTube playlist',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['playlist', 'videos'],
        properties: {
          playlist: { type: 'string' },
          videos: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string' } },
        },
      },
      outputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['playlistId', 'playlistUrl', 'items', 'stopReason'],
        properties: { items: { type: 'array', minItems: 1, maxItems: 10 } },
      },
    })
    expect(tool?.description).toContain('or to its Liked videos playlist')
    expect(tool?.description).toContain(
      'Each occurrence of a repeated video is processed separately.',
    )
    expect(tool?.description).toContain(
      'If an item is unconfirmed, open playlistUrl before trying again.',
    )
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidInput), async () => {
    for (const input of [
      { playlist: playlistId, videos: [] },
      { playlist: playlistId, videos: Array.from({ length: 11 }, () => video) },
      { playlist: playlistId, videos: video },
      { playlist: playlistId, videos: [1] },
      { playlist: 42, videos: [video] },
      { playlist: playlistId, videos: [video], extra: true },
    ]) {
      const response = await client.callTool({ name, arguments: input })
      expectMcpErrorContaining(response, 'Input validation error:')
    }
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidDestination), async () => {
    const response = await client.callTool({
      name,
      arguments: { playlist: 'not a playlist', videos: [video] },
    })
    expectMcpErrorContaining(response, '[2007]')
    expect(runTool).toHaveBeenCalledOnce()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorization), async () => {
    getActiveChannelClient.mockResolvedValueOnce(unlinked)
    const offline = await callWithBody([video], true)
    expect(offline.stopReason?.code).toBe(3201)
    expect(offline.stopReason?.message).toContain('auth login')
    expect(offline.items).toStrictEqual([
      { input: video, status: 'notExecuted', playlistItemId: null, error: null },
    ])
    expect(sendToGoogle).not.toHaveBeenCalled()
    sendToGoogle
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(Response.json({ id: 'after-login' }))
    const online = await callWithBody([video], false)
    expect(online.stopReason).toBeNull()
    expect(online.items[0]).toMatchObject({ status: 'added', playlistItemId: 'after-login' })
    expectInserts([video])
    expect(runTool).toHaveBeenCalledTimes(2)
    for (const [index, [toolName, signal]] of runTool.mock.calls.entries()) {
      expect(toolName).toBe(name)
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(getActiveChannelClient.mock.calls[index]).toEqual(['write', signal])
    }
  })

  it(caseTitle(cases.ordered), async () => {
    const references = [
      video,
      createVideoUrl({ format: 'shortened' }),
      second,
      third,
      video,
      second,
      video,
      third,
      second,
      video,
    ]
    const ids = [video, video, second, third, video, second, video, third, second, video]
    sendToGoogle.mockResolvedValueOnce(owned())
    const expectedItems = references.map((input, index) => {
      const playlistItemId = `item-${index}`
      sendToGoogle.mockResolvedValueOnce(Response.json({ id: playlistItemId }))
      return { input, status: 'added', playlistItemId, error: null }
    })
    const body = await callWithBody(references, false)
    expect(body.items).toStrictEqual(expectedItems)
    expect(body.stopReason).toBeNull()
    expectInserts(ids)
  })

  it(caseTitle(cases.videoFailures), async () => {
    sendToGoogle
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(rejection(404, 'videoNotFound'))
      .mockResolvedValueOnce(Response.json({ id: 'added' }))
    const mixed = await callWithBody([video, second], false)
    expect(mixed.stopReason).toBeNull()
    expect(mixed.items).toMatchObject([
      { status: 'failed', error: { code: 3301 } },
      { status: 'added', playlistItemId: 'added' },
    ])
    sendToGoogle
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(rejection(404, 'videoNotFound'))
      .mockResolvedValueOnce(rejection(404, 'videoNotFound'))
    const all = await callWithBody([second, third], false)
    expect(all.stopReason).toBeNull()
    expect(all.items).toMatchObject([
      { status: 'failed', error: { code: 3301 } },
      { status: 'failed', error: { code: 3301 } },
    ])
    expectInserts([video, second, second, third])
  })

  it(caseTitle(cases.operationStop), async () => {
    sendToGoogle
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(Response.json({ id: 'first' }))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
    const body = await callWithBody([video, second, third], true)
    expect(body.stopReason?.code).toBe(3304)
    expect(body.items).toStrictEqual([
      { input: video, status: 'added', playlistItemId: 'first', error: null },
      { input: second, status: 'unconfirmed', playlistItemId: null, error: body.stopReason },
      { input: third, status: 'notExecuted', playlistItemId: null, error: null },
    ])
    expectInserts([video, second])
  })

  it(caseTitle(cases.finalStop), async () => {
    sendToGoogle
      .mockResolvedValueOnce(owned())
      .mockResolvedValueOnce(Response.json({ id: 'first' }))
      .mockResolvedValueOnce(rejection(403, 'playlistContainsMaximumNumberOfVideos'))
    const body = await callWithBody([video, second], true)
    expect(body.stopReason?.code).toBe(3302)
    expect(body.items).toStrictEqual([
      { input: video, status: 'added', playlistItemId: 'first', error: null },
      { input: second, status: 'failed', playlistItemId: null, error: body.stopReason },
    ])
    expectInserts([video, second])
  })

  it(caseTitle(cases.likedDestination), async () => {
    const liked = 'LL-selected'
    const channel = { id: channelId, contentDetails: { relatedPlaylists: { likes: liked } } }
    sendToGoogle
      .mockResolvedValueOnce(Response.json({ items: [] }))
      .mockResolvedValueOnce(Response.json({ items: [channel] }))
      .mockResolvedValueOnce(Response.json({ id: 'liked-item' }))
    const permitted = await callWithBody([video], false, liked)
    expect(permitted.items[0]).toMatchObject({ status: 'added', playlistItemId: 'liked-item' })
    expect(permitted.stopReason).toBeNull()
    expectInserts([video], liked)

    sendToGoogle.mockClear()
    sendToGoogle
      .mockResolvedValueOnce(Response.json({ items: [] }))
      .mockResolvedValueOnce(Response.json({ items: [channel] }))
    const denied = await callWithBody([video], true, 'LL-other')
    expect(denied.stopReason?.code).toBe(3302)
    expect(denied.items[0]).toMatchObject({
      status: 'notExecuted',
      playlistItemId: null,
      error: null,
    })
    expectInserts([])
    expect(
      sendToGoogle.mock.calls.map(
        ([input]) => new URL(input instanceof Request ? input.url : input).pathname,
      ),
    ).toStrictEqual(['/youtube/v3/playlists', '/youtube/v3/channels'])
  })
})
