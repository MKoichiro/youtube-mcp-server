import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerRemoveVideosFromPlaylist } from '#src/tools/removeVideosFromPlaylist/registerRemoveVideosFromPlaylist'
import type { RemoveVideosFromPlaylistResult } from '#src/tools/removeVideosFromPlaylist/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { confirmOwnedPlaylistTarget } from '#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget'
import { findPlaylistItemIdsInPlaylist } from '#src/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist'
import { removePlaylistItem } from '#src/youtubeDataApi/playlists/removePlaylistItem'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerRemoveVideosFromPlaylistSuite } from '#test/cases/integration/tools/removeVideosFromPlaylist/registerRemoveVideosFromPlaylist'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining, type McpToolResultLike } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/playlists/confirmOwnedPlaylistTarget')
vi.mock('#src/youtubeDataApi/playlists/findPlaylistItemIdsInPlaylist')
vi.mock('#src/youtubeDataApi/playlists/removePlaylistItem')

const cases = registerRemoveVideosFromPlaylistSuite.cases
const name = 'remove-videos-from-playlist'
const playlistId = 'PLstudy'
const playlistUrl = 'https://www.youtube.com/playlist?list=PLstudy'
const activeChannel = {
  channelId: 'channel-A',
  youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
  confirmStillActive: () => Promise.resolve(success(undefined)),
}
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const confirmOwner = vi.mocked(confirmOwnedPlaylistTarget)
const findMembers = vi.mocked(findPlaylistItemIdsInPlaylist)
const removeItem = vi.mocked(removePlaylistItem)
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let server: McpServer
let client: Client

/**
 * @param response - Result received over the MCP connection.
 * @param expected - Public removal result expected for this call.
 * @returns No value.
 */
const expectRemoval = (
  response: McpToolResultLike,
  expected: RemoveVideosFromPlaylistResult,
): void => {
  expect(response.isError).toBe(expected.stopReason !== null)
  expect(response.structuredContent).toStrictEqual(expected)
  expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(expected) }])
}

beforeEach(async () => {
  vi.resetAllMocks()
  getActiveChannelClient.mockResolvedValue(success(activeChannel))
  confirmOwner.mockResolvedValue(success(undefined))
  removeItem.mockResolvedValue({ status: 'removed' })
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'playlist-removal-registration-test', version: '1.0.0' })
  registerRemoveVideosFromPlaylist(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerRemoveVideosFromPlaylist', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const required = ['playlistItemId', 'status', 'error']
    expect(tools[0]).toMatchObject({
      name,
      title: 'Remove entries from a YouTube playlist',
      annotations: { readOnlyHint: false, destructiveHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['playlist', 'playlistItemIds'],
        properties: {
          playlist: { type: 'string' },
          playlistItemIds: { type: 'array', minItems: 1, items: { type: 'string' } },
        },
      },
      outputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['playlistId', 'items', 'stopReason'],
        properties: {
          items: {
            type: 'array',
            minItems: 1,
            items: {
              oneOf: [
                {
                  required,
                  properties: {
                    status: { enum: ['removed', 'notFound', 'notExecuted'] },
                    error: { type: 'null' },
                  },
                },
                {
                  required,
                  properties: {
                    status: { enum: ['failed', 'unconfirmed'] },
                    error: { type: 'object', required: ['code', 'message'] },
                  },
                },
              ],
            },
          },
        },
      },
    })
    expect(tools[0]?.description).toContain('list-playlist-items')
    expect(tools[0]?.description).toContain('The videos remain on YouTube.')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.completed), async () => {
    const ids = ['first', 'absent', 'first', 'second']
    findMembers.mockResolvedValue(success(new Set(['second', 'first'])))
    const response = await client.callTool({
      name,
      arguments: { playlist: playlistUrl, playlistItemIds: ids },
    })
    expectRemoval(response, {
      playlistId,
      items: [
        { playlistItemId: 'first', status: 'removed', error: null },
        { playlistItemId: 'absent', status: 'notFound', error: null },
        { playlistItemId: 'second', status: 'removed', error: null },
      ],
      stopReason: null,
    })
    expect(runTool).toHaveBeenCalledExactlyOnceWith(
      name,
      expect.any(AbortSignal),
      expect.any(Function),
    )
    const signal = runTool.mock.calls[0]![1]
    expect(getActiveChannelClient).toHaveBeenCalledExactlyOnceWith('write', signal)
    expect(confirmOwner).toHaveBeenCalledExactlyOnceWith(playlistId, activeChannel, signal)
    expect(findMembers).toHaveBeenCalledExactlyOnceWith(
      playlistId,
      new Set(ids),
      activeChannel.youtubeClient,
      signal,
    )
    expect(removeItem.mock.calls).toStrictEqual([
      ['first', activeChannel, signal],
      ['second', activeChannel, signal],
    ])
  })

  it(caseTitle(cases.itemFailure), async () => {
    const ids = ['gone', 'last']
    findMembers.mockResolvedValue(success(new Set(ids)))
    const { error } = failure(EN.PLAYLIST_ITEM_NOT_FOUND_AT_DELETION)
    removeItem.mockResolvedValueOnce({ status: 'failed', scope: 'item', error })
    const response = await client.callTool({
      name,
      arguments: { playlist: playlistId, playlistItemIds: ids },
    })
    expectRemoval(response, {
      playlistId,
      items: [
        { playlistItemId: 'gone', status: 'failed', error: { code: 3306, message: error.message } },
        { playlistItemId: 'last', status: 'removed', error: null },
      ],
      stopReason: null,
    })
    expect(removeItem.mock.calls.map(([id]) => id)).toEqual(ids)
  })

  it(caseTitle(cases.stopped), async () => {
    const ids = ['first', 'uncertain', 'last']
    findMembers.mockResolvedValue(success(new Set(ids)))
    const { error } = failure(EN.PLAYLIST_WRITE_UNCONFIRMED, {
      params: { target: 'the target playlist' },
    })
    removeItem
      .mockResolvedValueOnce({ status: 'removed' })
      .mockResolvedValueOnce({ status: 'unconfirmed', scope: 'operation', error })
    const response = await client.callTool({
      name,
      arguments: { playlist: playlistId, playlistItemIds: ids },
    })
    const stopReason = { code: 3304, message: error.message }
    expectRemoval(response, {
      playlistId,
      items: [
        { playlistItemId: 'first', status: 'removed', error: null },
        { playlistItemId: 'uncertain', status: 'unconfirmed', error: stopReason },
        { playlistItemId: 'last', status: 'notExecuted', error: null },
      ],
      stopReason,
    })
    expect(removeItem.mock.calls.map(([id]) => id)).toEqual(['first', 'uncertain'])
  })

  it(caseTitle(cases.authorization), async () => {
    const denied = failure(EN.AUTH_WRITE_SCOPE_NOT_GRANTED)
    getActiveChannelClient.mockResolvedValueOnce(denied)
    const input = { playlist: playlistId, playlistItemIds: ['first'] }
    const before = await client.callTool({ name, arguments: input })
    expectRemoval(before, {
      playlistId,
      items: [{ playlistItemId: 'first', status: 'notExecuted', error: null }],
      stopReason: { code: 3233, message: denied.error.message },
    })
    expect(confirmOwner).not.toHaveBeenCalled()
    expect(findMembers).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()

    findMembers.mockResolvedValueOnce(success(new Set(['first'])))
    const after = await client.callTool({ name, arguments: input })
    expectRemoval(after, {
      playlistId,
      items: [{ playlistItemId: 'first', status: 'removed', error: null }],
      stopReason: null,
    })
    expect(getActiveChannelClient.mock.calls).toStrictEqual(
      runTool.mock.calls.map(([, signal]) => ['write', signal]),
    )
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.cancellation), async () => {
    let finish!: () => void
    const pendingLookup = new Promise<void>((resolve) => {
      finish = resolve
    })
    const started = new Promise<AbortSignal>((resolve) => {
      findMembers.mockImplementationOnce(async (_playlist, ids, _client, signal) => {
        resolve(signal)
        await pendingLookup
        return success(ids)
      })
    })
    const controller = new AbortController()
    const pending = client.callTool(
      { name, arguments: { playlist: playlistId, playlistItemIds: ['first'] } },
      { signal: controller.signal },
    )
    const rejected = expect(pending).rejects.toBeDefined()
    try {
      const signal = await started
      expect(runTool.mock.calls[0]?.[1]).toBe(signal)
      expect(getActiveChannelClient.mock.calls[0]?.[1]).toBe(signal)
      controller.abort()
      await rejected
      await vi.waitFor(() => expect(signal.aborted).toBe(true))
    } finally {
      finish()
    }
    await runner.waitForTools()
    expect(removeItem).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidPlaylist), async () => {
    const response = await client.callTool({
      name,
      arguments: { playlist: 'invalid playlist', playlistItemIds: ['first'] },
    })
    expectMcpErrorContaining(response, '[2007]')
    expect(runTool).toHaveBeenCalledOnce()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidInput, {
      missing: { playlist: playlistId },
      empty: { playlist: playlistId, playlistItemIds: [] },
      comma: { playlist: playlistId, playlistItemIds: ['first,second'] },
      extra: { playlist: playlistId, playlistItemIds: ['first'], videoId: 'first' },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(removeItem).not.toHaveBeenCalled()
  })
})
