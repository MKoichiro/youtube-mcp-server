import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'

import type { Client } from '@modelcontextprotocol/client'
import { assert, expect } from 'vitest'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { publishedNames } from '#test/fixtures/publishedTools'
import { YTF } from '#test/fixtures/youtube'

const name = 'move-playlist-item'
const playlistId = 'PL-move'
const updatedEntries = ['entry-selected', 'entry-rejected', 'entry-lost', 'entry-cancelled']
const requestOptions = { timeout: 15_000 }
const writable = {
  version: 1,
  status: 'ready',
  activeChannelId: 'channel-a',
  clientConfig: { clientId: 'fixture-id', clientSecret: 'fixture-secret' },
  channels: [{ channelId: 'channel-a', displayName: 'A', refreshToken: 'fixture-write-refresh' }],
} satisfies AuthStoreState

/**
 * @param path - JSON lines written at the SDK fetch boundary.
 * @returns The records in dispatch order.
 */
const readRecords = async (path: string): Promise<unknown[]> =>
  (await readFile(path, 'utf8'))
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown)

/**
 * Check the complete request history after the server has settled all tools and exited.
 *
 * @param requestsPath - Final outgoing YouTube request log for one transport.
 * @returns After checking the unsent out-of-range update and one PUT per submitted entry.
 */
export const expectFinalMoveRequests = async (requestsPath: string): Promise<void> => {
  const items = '/youtube/v3/playlistItems'
  const ownership = { method: 'GET', path: '/youtube/v3/playlists', query: { mine: 'true' } }
  expect(await readRecords(requestsPath)).toMatchObject([
    ownership,
    ...updatedEntries.flatMap((id) => [
      ownership,
      { method: 'GET', path: items, query: { id } },
      { method: 'PUT', path: items, bodyId: id },
    ]),
  ])
}

/**
 * Move entries on the built server and cancel a final update after its PUT reaches the fixture.
 *
 * @param client - Connected SDK client using the transport under test.
 * @param recordPath - Temporary authorization file and cancellation marker prefix.
 * @param requestsPath - File recording every outgoing YouTube request.
 * @returns After checking public MCP results, submitted resource bodies and the upstream abort.
 */
export const exerciseMovePlaylistItem = async (
  client: Client,
  recordPath: string,
  requestsPath: string,
): Promise<void> => {
  const { tools } = await client.listTools(undefined, requestOptions)
  expect(tools).toHaveLength(publishedNames.length)
  expect(tools.find((tool) => tool.name === name)?.annotations).toMatchObject({
    readOnlyHint: false,
    destructiveHint: true,
  })
  /**
   * @param playlistItemId - Target occurrence within the owned playlist.
   * @param playlistPosition - One-based requested position.
   * @param expected - Public status, error and confirmed position when available.
   * @returns After comparing both MCP representations and the error flag.
   */
  const expectMove = async (
    playlistItemId: string,
    playlistPosition: number,
    expected: { status: string; error: object | null; playlistPosition?: number },
  ) => {
    const response = await client.callTool(
      { name, arguments: { playlist: playlistId, playlistItemId, playlistPosition } },
      requestOptions,
    )
    const body = { playlistId, playlistItemId, ...expected }
    expect(response.structuredContent).toStrictEqual(body)
    expect(response.content).toStrictEqual([
      { type: 'text', text: JSON.stringify(response.structuredContent) },
    ])
    expect(response.isError).toBe(expected.status !== 'moved')
  }

  await expectMove('entry-selected', 2, {
    status: 'notExecuted',
    error: {
      code: 3201,
      message:
        'Google connection required. Run youtube-mcp-server auth login --client-file <path>.',
    },
  })
  expect(existsSync(requestsPath)).toBe(false)
  await writeFile(recordPath, JSON.stringify(writable), { flag: 'wx' })
  await expectMove('entry-selected', 5, {
    status: 'notExecuted',
    error: { code: 3311, message: 'Choose a playlistPosition from 1 to 4.' },
  })
  await expectMove('entry-selected', 2, { status: 'moved', playlistPosition: 2, error: null })
  await expectMove('entry-rejected', 2, {
    status: 'failed',
    error: {
      code: 3310,
      message:
        'YouTube requires manual ordering for this move. Set the playlist to manual order on YouTube before moving the item.',
    },
  })
  await expectMove('entry-lost', 2, {
    status: 'unconfirmed',
    error: {
      code: 3304,
      message:
        'The move may have taken effect. Use list-playlist-items to check the current position of the same playlistItemId before deciding whether to try again.',
    },
  })

  const controller = new AbortController()
  const reason = 'cancel the pending move'
  const call = client.callTool(
    {
      name,
      arguments: { playlist: playlistId, playlistItemId: 'entry-cancelled', playlistPosition: 2 },
    },
    { ...requestOptions, signal: controller.signal },
  )
  const outcome = call.catch((error: unknown) => error)
  try {
    await expect.poll(() => existsSync(recordPath + '.started'), { timeout: 8_000 }).toBe(true)
    controller.abort(reason)
    const error = await outcome
    assert(error instanceof Error)
    expect(error.message).toContain(reason)
    await expect.poll(() => existsSync(recordPath + '.aborted'), { timeout: 8_000 }).toBe(true)
  } finally {
    controller.abort()
  }
  expect(await readRecords(recordPath + '.puts')).toStrictEqual(
    updatedEntries.map((id) => ({
      id,
      snippet: {
        playlistId,
        resourceId: { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT },
        position: 1,
      },
    })),
  )
}
