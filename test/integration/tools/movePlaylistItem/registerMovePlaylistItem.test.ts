import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerMovePlaylistItem } from '#src/tools/movePlaylistItem/registerMovePlaylistItem'
import {
  movePlaylistItemOutputSchema,
  type MovePlaylistItemResult,
} from '#src/tools/movePlaylistItem/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { caseTitle } from '#test/cases/helpers'
import { registerMovePlaylistItemSuite } from '#test/cases/integration/tools/movePlaylistItem/registerMovePlaylistItem'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerMovePlaylistItemSuite.cases
const name = 'move-playlist-item'
const playlistId = 'PLstudy'
const playlistItemId = 'entry-B'
const input = {
  playlist: 'https://www.youtube.com/playlist?list=PLstudy',
  playlistItemId,
  playlistPosition: 2,
}
const resourceId = { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT }
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'selected-channel-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  vi.resetAllMocks()
  getActiveChannelClient.mockResolvedValue(
    success({
      channelId: 'channel-A',
      youtubeClient,
      confirmStillActive: () => Promise.resolve(success(undefined)),
    }),
  )
  send
    .mockResolvedValueOnce(
      Response.json({ items: [{ id: playlistId, contentDetails: { itemCount: 3 } }] }),
    )
    .mockResolvedValueOnce(
      Response.json({ items: [{ id: playlistItemId, snippet: { playlistId, resourceId } }] }),
    )
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'playlist-move-registration-test', version: '1.0.0' })
  registerMovePlaylistItem(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

/**
 * @param status - Expected move outcome returned over MCP.
 * @param playlistPosition - One-based destination supplied by the client. Defaults to position 2.
 * @returns The validated result whose JSON text and structured content match.
 */
const callMove = async (
  status: MovePlaylistItemResult['status'],
  playlistPosition = input.playlistPosition,
) => {
  const response = await client.callTool({ name, arguments: { ...input, playlistPosition } })
  expect(runTool).toHaveBeenCalledExactlyOnceWith(
    name,
    expect.any(AbortSignal),
    expect.any(Function),
  )
  expect(getActiveChannelClient).toHaveBeenCalledExactlyOnceWith('write', runTool.mock.calls[0]![1])
  const result = movePlaylistItemOutputSchema.parse(response.structuredContent)
  expect(result).toMatchObject({ playlistId, playlistItemId, status })
  expect(response.isError).toBe(status !== 'moved')
  expect(response.content).toStrictEqual([
    { type: 'text', text: JSON.stringify(response.structuredContent) },
  ])
  return result
}

/** @returns The HTTP methods sent to the YouTube API, in order. */
const methods = () => send.mock.calls.map(([, options]) => options?.method)

describe('registerMovePlaylistItem', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    const failureFields = ['playlistId', 'playlistItemId', 'status', 'error']
    expect(tools).toHaveLength(1)
    expect(tools[0]).toMatchObject({
      name,
      title: 'Move an entry within a YouTube playlist',
      annotations: { readOnlyHint: false, destructiveHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['playlist', 'playlistItemId', 'playlistPosition'],
        properties: {
          playlist: { type: 'string' },
          playlistItemId: { type: 'string' },
          playlistPosition: { type: 'integer', minimum: 1 },
        },
      },
      outputSchema: {
        type: 'object',
        oneOf: [
          {
            required: ['playlistId', 'playlistItemId', 'status', 'playlistPosition', 'error'],
            properties: {
              status: { const: 'moved' },
              playlistPosition: { minimum: 1 },
              error: { type: 'null' },
            },
          },
          { required: failureFields, properties: { status: { const: 'notExecuted' } } },
          { required: failureFields, properties: { status: { const: 'failed' } } },
          {
            required: failureFields,
            properties: {
              status: { const: 'unconfirmed' },
              error: { properties: { code: { const: 3304 } } },
            },
          },
        ],
      },
    })
    expect(tools[0]?.description).toContain('playlistItemId from list-playlist-items')
    expect(tools[0]?.description).toContain('ask which entry to move')
    expect(tools[0]?.description).toContain('before deciding whether to retry')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidInput), async () => {
    for (const args of [
      { playlist: playlistId, playlistPosition: 1 },
      { ...input, playlistItemId: 'entry-A,entry-B' },
      { ...input, playlistPosition: 0 },
      { ...input, playlistPosition: 1.5 },
      { ...input, videoId: resourceId.videoId },
    ]) {
      expectMcpErrorContaining(
        await client.callTool({ name, arguments: args }),
        'Input validation error:',
      )
    }
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorization), async () => {
    const denied = failure(EN.AUTH_CONNECTION_REQUIRED, {
      params: { loginCommand: 'auth login --client-file <path>' },
    })
    getActiveChannelClient.mockResolvedValueOnce(denied)
    const result = await callMove('notExecuted')
    expect(result.error).toStrictEqual({ code: 3201, message: denied.error.message })
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.moved), async () => {
    send.mockResolvedValueOnce(
      Response.json({ id: playlistItemId, snippet: { playlistId, position: 1 } }),
    )
    expect(await callMove('moved')).toStrictEqual({
      playlistId,
      playlistItemId,
      status: 'moved',
      playlistPosition: 2,
      error: null,
    })
    expect(methods()).toStrictEqual(['GET', 'GET', 'PUT'])
    const [lookup] = send.mock.calls[1]!
    expect(new URL(lookup instanceof Request ? lookup.url : lookup).searchParams.get('id')).toBe(
      playlistItemId,
    )
    const body = send.mock.calls[2]?.[1]?.body
    assert(typeof body === 'string')
    expect(JSON.parse(body)).toStrictEqual({
      id: playlistItemId,
      snippet: { playlistId, resourceId, position: 1 },
    })
  })

  it(caseTitle(cases.outOfRange), async () => {
    const result = await callMove('notExecuted', 4)
    expect(result.error).toStrictEqual({
      code: 3311,
      message: 'Choose a playlistPosition from 1 to 3.',
    })
    expect(methods()).toStrictEqual(['GET'])
  })

  it(caseTitle(cases.rejected), async () => {
    send.mockResolvedValueOnce(
      Response.json({ error: { errors: [{ reason: 'manualSortRequired' }] } }, { status: 400 }),
    )
    const result = await callMove('failed')
    expect(result.error?.code).toBe(3310)
    expect(result.error?.message).toContain('manual order')
    expect(methods()).toStrictEqual(['GET', 'GET', 'PUT'])
  })

  it(caseTitle(cases.unconfirmed), async () => {
    send.mockRejectedValueOnce(new TypeError('Connection lost during update'))
    const result = await callMove('unconfirmed')
    expect(result.error?.code).toBe(3304)
    expect(result.error?.message).toContain('current position of the same playlistItemId')
    expect(methods()).toStrictEqual(['GET', 'GET', 'PUT'])
  })
})
