import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerDeletePlaylist } from '#src/tools/deletePlaylist/registerDeletePlaylist'
import type { DeletePlaylistResult } from '#src/tools/deletePlaylist/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { deletePlaylist } from '#src/youtubeDataApi/playlists/deletePlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerDeletePlaylistSuite } from '#test/cases/integration/tools/deletePlaylist/registerDeletePlaylist'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining, type McpToolResultLike } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget')
vi.mock('#src/youtubeDataApi/playlists/deletePlaylist')

const cases = registerDeletePlaylistSuite.cases
const name = 'delete-playlist'
const playlistId = 'PL_study-2'
const channel: ActiveChannelClient = {
  channelId: 'channel-a',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: vi.fn(),
}
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const confirm = vi.mocked(confirmOwnedPlaylistTarget)
const remove = vi.mocked(deletePlaylist)
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let client: Client
let server: McpServer

/**
 * @param response - Result received by the MCP client.
 * @param expected - Deletion outcome and normalized playlist ID.
 * @returns No value.
 */
const expectDeletionResult = (
  response: McpToolResultLike,
  expected: DeletePlaylistResult,
): void => {
  expect(response.isError).toBe(expected.status !== 'deleted')
  expect(response.structuredContent).toStrictEqual(expected)
  expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(expected) }])
}

beforeEach(async () => {
  vi.resetAllMocks()
  getActiveChannelClient.mockResolvedValue(success(channel))
  confirm.mockResolvedValue(success(undefined))
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'delete-playlist-registration-test', version: '1.0.0' })
  registerDeletePlaylist(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerDeletePlaylist', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const required = ['playlistId', 'status', 'error']
    expect(tools[0]).toMatchObject({
      name,
      title: 'Delete a YouTube playlist',
      annotations: { readOnlyHint: false, destructiveHint: true },
      inputSchema: {
        type: 'object',
        required: ['playlist'],
        additionalProperties: false,
        properties: { playlist: { type: 'string' } },
      },
      outputSchema: {
        type: 'object',
        oneOf: [
          { required, properties: { status: { const: 'deleted' }, error: { type: 'null' } } },
          {
            required,
            properties: {
              status: { enum: ['notExecuted', 'failed'] },
              error: {
                required: ['code', 'message'],
                properties: { code: { not: { const: 3304 } } },
              },
            },
          },
          {
            required,
            properties: {
              status: { const: 'unconfirmed' },
              error: { required: ['code', 'message'], properties: { code: { const: 3304 } } },
            },
          },
        ],
      },
    })
    expect(tools[0]?.description).toContain('remove-videos-from-playlist')
    expect(tools[0]?.description).toContain('list-my-playlists')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.deleted), async () => {
    remove.mockResolvedValueOnce({ status: 'deleted' })
    const response = await client.callTool({
      name,
      arguments: { playlist: 'https://www.youtube.com/playlist?list=PL_study-2' },
    })
    expectDeletionResult(response, { playlistId, status: 'deleted', error: null })
    expect(runTool).toHaveBeenCalledExactlyOnceWith(
      name,
      expect.any(AbortSignal),
      expect.any(Function),
    )
    const signal = runTool.mock.calls[0]![1]
    expect(getActiveChannelClient).toHaveBeenCalledExactlyOnceWith('write', signal)
    expect(confirm).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal)
    expect(remove).toHaveBeenCalledExactlyOnceWith(playlistId, channel, signal)
  })

  it.each(
    caseRows(cases.invalidInput, {
      missing: {},
      wrongType: { playlist: 42 },
      extra: { playlist: playlistId, playlistItemIds: ['entry-A'] },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidReference), async () => {
    const response = await client.callTool({ name, arguments: { playlist: 'two words' } })
    expectMcpErrorContaining(response, '[2007]')
    expect(runTool).toHaveBeenCalledOnce()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.notExecuted), async () => {
    const offline = failure(EN.AUTH_CONNECTION_REQUIRED, { params: { loginCommand: 'auth login' } })
    getActiveChannelClient.mockResolvedValueOnce(offline)
    const response = await client.callTool({ name, arguments: { playlist: playlistId } })
    expectDeletionResult(response, {
      playlistId,
      status: 'notExecuted',
      error: { code: 3201, message: offline.error.message },
    })
    expect(confirm).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.deletionFailure, {
      rejected: {
        error: new AppError(EN.PLAYLIST_MANAGEMENT_TARGET_UNAVAILABLE, {
          params: { reason: 'YouTube could not find the playlist when deletion was requested' },
        }),
        expected: {
          playlistId,
          status: 'failed',
          error: {
            code: 3305,
            message:
              'YouTube could not find the playlist when deletion was requested. Check the channel and playlist ID.',
          },
        },
      },
      lost: {
        error: new AppError(EN.PLAYLIST_WRITE_UNCONFIRMED, {
          params: { target: 'your playlists' },
        }),
        expected: {
          playlistId,
          status: 'unconfirmed',
          error: {
            code: 3304,
            message:
              'The write may have taken effect. Check your playlists on YouTube before deciding whether to try again.',
          },
        },
      },
    } as const),
  )('$name', async ({ data: { expected, error } }) => {
    remove.mockResolvedValueOnce({ status: expected.status, error })
    const response = await client.callTool({ name, arguments: { playlist: playlistId } })
    expectDeletionResult(response, expected)
    expect(remove).toHaveBeenCalledOnce()
  })
})
