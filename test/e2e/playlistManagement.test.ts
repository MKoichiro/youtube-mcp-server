import { mkdtempDisposable, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { assert, describe, expect, it } from 'vitest'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { playlistManagementSuite } from '#test/cases/e2e/playlistManagement'
import { caseRows } from '#test/cases/helpers'
import { startHttpProcess } from '#test/fixtures/httpProcess'
import { legacyPlaylistContinuations } from '#test/fixtures/legacyPlaylistCursors'
import { languageScenarios } from '#test/fixtures/playlistLanguageUpdates'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining, type McpToolResultLike } from '#test/helpers/mcpAssertions'
import { expectPlaylistManagementCancellation } from '#test/helpers/playlistManagementCancellation'

const entrypoint = fileURLToPath(new URL('../../dist/src/index.js', import.meta.url))
const requestOptions = { timeout: 15_000 }
const channelId = 'UCabcdefghijklmnopqrstuv'
const writable = {
  version: 1,
  status: 'ready',
  activeChannelId: 'channel-a',
  clientConfig: { clientId: 'fixture-id', clientSecret: 'fixture-secret' },
  channels: [{ channelId: 'channel-a', displayName: 'A', refreshToken: 'fixture-write-refresh' }],
} satisfies AuthStoreState

/**
 * Compare both MCP representations of a public result, including the error flag.
 *
 * @param result - Response from the built server.
 * @param expected - Public object expected by the client.
 * @param isError - Whether the operation stopped with an error.
 * @returns No value.
 */
const expectBody = (result: McpToolResultLike, expected: object, isError = false): void => {
  expect(result.isError).toBe(isError)
  expect(result.structuredContent).toStrictEqual(expected)
  expect(result.content).toStrictEqual([{ type: 'text', text: JSON.stringify(expected) }])
}

/**
 * @param path - JSON lines written once per outgoing YouTube request.
 * @returns The ordered request records observed at the SDK fetch boundary.
 */
const readRequestHistory = async (path: string) =>
  (await readFile(path, 'utf8'))
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown)

/**
 * Check the fixture's ordered Google SDK history before the language and compatibility calls.
 *
 * @param path - JSON lines written once per outgoing YouTube request.
 * @returns After checking every request, including reads, writes and their targets.
 */
const expectRequestHistory = async (path: string) => {
  const records = await readRequestHistory(path)
  const playlists = '/youtube/v3/playlists'
  const playlistItems = '/youtube/v3/playlistItems'
  const channels = '/youtube/v3/channels'
  const ownership = { method: 'GET', path: playlists, query: { mine: 'true', part: 'id' } }
  const channelPage = { channelId, maxResults: '1' }

  expect(records).toMatchObject([
    { method: 'GET', path: channels, query: { forHandle: '@FixtureChannel' } },
    { method: 'GET', path: playlists, query: channelPage },
    { method: 'GET', path: playlists, query: { ...channelPage, pageToken: 'public-next' } },
    { method: 'GET', path: channels, query: { forHandle: '@MissingChannel' } },
    ownership,
    { method: 'GET', path: playlistItems, query: { id: 'item-selected' } },
    { method: 'DELETE', path: playlistItems, query: { id: 'item-selected' } },
    ownership,
    { method: 'GET', path: playlistItems, query: { id: 'item-first,item-unknown,item-last' } },
    { method: 'DELETE', path: playlistItems, query: { id: 'item-first' } },
    { method: 'DELETE', path: playlistItems, query: { id: 'item-unknown' } },
    ownership,
    { method: 'GET', path: playlists, query: { id: 'PL-managed' } },
    { method: 'PUT', path: playlists, bodyId: 'PL-managed' },
    ownership,
    { method: 'GET', path: playlists, query: { id: 'PL-conflict' } },
    { method: 'PUT', path: playlists, bodyId: 'PL-conflict' },
    ownership,
    { method: 'DELETE', path: playlists, query: { id: 'PL-delete' } },
    ownership,
    { method: 'DELETE', path: playlists, query: { id: 'PL-delete-rejected' } },
  ])
}

/**
 * Run consecutive language edits against resources persisted by the synthetic YouTube service.
 * The service compares the exact body before applying each PUT and returning it to the SDK.
 *
 * @param client - SDK client connected to the built server.
 * @param path - Serialized requests with credentials and private text excluded.
 * @returns After verifying public results, fetched fields and the number of writes for each call.
 */
const expectLanguageEdits = async (client: Client, path: string) => {
  let offset = (await readRequestHistory(path)).length
  for (const { id, steps } of languageScenarios) {
    let version = 0
    for (const { edit, result } of steps) {
      const response = await client.callTool(
        { name: 'update-playlist', arguments: { playlist: id, ...edit } },
        requestOptions,
      )
      const history = await readRequestHistory(path)
      const sent = history.slice(offset)
      offset = history.length
      const fields = ['id', 'etag', 'snippet(title,description,defaultLanguage)', 'localizations']
      const parts = ['snippet', 'localizations']
      if (edit.privacyStatus !== undefined) {
        fields.push('status(privacyStatus,podcastStatus)')
        parts.push('status')
      }
      const expected: object[] = [
        { method: 'GET', path: '/youtube/v3/playlists', query: { mine: 'true', part: 'id' } },
        {
          method: 'GET',
          path: '/youtube/v3/playlists',
          query: {
            id,
            part: parts.join(','),
            fields: `items(${fields.join(',')})`,
          },
        },
      ]
      if (typeof result === 'string') {
        expectBody(
          response,
          { playlistId: id, status: 'notExecuted', error: { code: 3309, message: result } },
          true,
        )
      } else {
        expectBody(response, { playlistId: id, status: 'updated', error: null })
        expected.push({
          method: 'PUT',
          path: '/youtube/v3/playlists',
          bodyId: id,
          ifMatch: `"version-${version}"`,
          query: { part: Object.keys(result).join(',') },
        })
        version++
      }
      expect(sent).toMatchObject(expected)
    }
  }
}

/**
 * Exercise the four public tools in an initially unlinked built server, then resume old cursors.
 *
 * @param client - Connected SDK client on the transport under test.
 * @param recordPath - Credential record created only after the public calls.
 * @param requestsPath - File where the fixture records actual outgoing requests.
 * @returns After checking public results, exact requests, old cursors and cancellation.
 */
const exercisePlaylistManagement = async (
  client: Client,
  recordPath: string,
  requestsPath: string,
) => {
  const tools = await client.listTools(undefined, requestOptions)
  expect(tools.tools).toHaveLength(14)
  expect(tools.tools.find(({ name }) => name === 'update-playlist')?.inputSchema).toMatchObject({
    type: 'object',
    additionalProperties: false,
    required: ['playlist'],
    properties: { originalLanguage: { type: 'string' }, targetLanguage: { type: 'string' } },
    anyOf: ['title', 'description', 'privacyStatus', 'originalLanguage'].map((key) => ({
      required: [key],
    })),
  })

  const first = await client.callTool(
    {
      name: 'list-channel-playlists',
      arguments: { channel: '@FixtureChannel', pageSize: 1 },
    },
    requestOptions,
  )
  const page = first.structuredContent
  assert(typeof page === 'object' && page !== null && 'nextCursor' in page)
  const cursor = page.nextCursor
  assert(typeof cursor === 'string' && cursor.length > 0)
  expectBody(first, { channelId, playlists: [], nextCursor: cursor })
  const last = await client.callTool(
    { name: 'list-channel-playlists', arguments: { cursor } },
    requestOptions,
  )
  expectBody(last, {
    channelId,
    playlists: [{ playlistId: 'PL-public', title: 'Public collection', itemCount: 2 }],
    nextCursor: null,
  })
  const missing = await client.callTool(
    { name: 'list-channel-playlists', arguments: { channel: '@MissingChannel' } },
    requestOptions,
  )
  expect(expectMcpErrorContaining(missing, '[3235]')).toBe(
    'Channel not found. Check the channel ID, handle, or URL. [3235]',
  )

  const invalid = [
    {
      name: 'remove-videos-from-playlist',
      arguments: { playlist: 'invalid reference', playlistItemIds: ['item-selected'] },
    },
    {
      name: 'update-playlist',
      arguments: { playlist: 'invalid reference', title: 'fixture-private-title' },
    },
    { name: 'delete-playlist', arguments: { playlist: 'invalid reference' } },
  ]
  for (const call of invalid) {
    const result = await client.callTool(call, requestOptions)
    expect(expectMcpErrorContaining(result, '[2007]')).toBe(
      'Pass a YouTube playlist ID or a playlist page URL such as https://www.youtube.com/playlist?list=ID. [2007]',
    )
  }

  for (const edit of [
    { targetLanguage: 'ja' },
    { title: 'Test', targetLanguage: 'en_US' },
    { originalLanguage: null },
  ]) {
    const response = await client.callTool(
      { name: 'update-playlist', arguments: { playlist: 'PL-managed', ...edit } },
      requestOptions,
    )
    expectMcpErrorContaining(response, 'Input validation error:')
  }

  await writeFile(recordPath, JSON.stringify(writable), { flag: 'wx' })
  const removed = await client.callTool(
    {
      name: 'remove-videos-from-playlist',
      arguments: { playlist: 'PL-managed', playlistItemIds: ['item-selected', 'item-selected'] },
    },
    requestOptions,
  )
  expectBody(removed, {
    playlistId: 'PL-managed',
    items: [{ playlistItemId: 'item-selected', status: 'removed', error: null }],
    stopReason: null,
  })
  const partial = await client.callTool(
    {
      name: 'remove-videos-from-playlist',
      arguments: {
        playlist: 'PL-managed',
        playlistItemIds: ['item-first', 'item-unknown', 'item-last'],
      },
    },
    requestOptions,
  )
  const unconfirmed = {
    code: 3304,
    message:
      'The write may have taken effect. Check the target playlist on YouTube before deciding whether to try again.',
  }
  expectBody(
    partial,
    {
      playlistId: 'PL-managed',
      items: [
        { playlistItemId: 'item-first', status: 'removed', error: null },
        { playlistItemId: 'item-unknown', status: 'unconfirmed', error: unconfirmed },
        { playlistItemId: 'item-last', status: 'notExecuted', error: null },
      ],
      stopReason: unconfirmed,
    },
    true,
  )

  const updated = await client.callTool(
    { name: 'update-playlist', arguments: { playlist: 'PL-managed', description: '' } },
    requestOptions,
  )
  expectBody(updated, { playlistId: 'PL-managed', status: 'updated', error: null })
  const conflict = await client.callTool(
    {
      name: 'update-playlist',
      arguments: { playlist: 'PL-conflict', description: 'fixture-private-notes' },
    },
    requestOptions,
  )
  expectBody(
    conflict,
    {
      playlistId: 'PL-conflict',
      status: 'failed',
      error: {
        code: 3308,
        message:
          'The playlist changed before this update. Check its current settings before editing it again.',
      },
    },
    true,
  )
  const deleted = await client.callTool(
    { name: 'delete-playlist', arguments: { playlist: 'PL-delete' } },
    requestOptions,
  )
  expectBody(deleted, { playlistId: 'PL-delete', status: 'deleted', error: null })
  const rejected = await client.callTool(
    { name: 'delete-playlist', arguments: { playlist: 'PL-delete-rejected' } },
    requestOptions,
  )
  expectBody(
    rejected,
    {
      playlistId: 'PL-delete-rejected',
      status: 'failed',
      error: {
        code: 3305,
        message:
          'YouTube could not find the playlist when deletion was requested. Check the channel and playlist ID.',
      },
    },
    true,
  )
  await expectRequestHistory(requestsPath)
  await expectLanguageEdits(client, requestsPath)

  for (const { name, cursor: previous, expected } of legacyPlaylistContinuations) {
    const result = await client.callTool({ name, arguments: { cursor: previous } }, requestOptions)
    expectBody(result, expected)
  }
  await expectPlaylistManagementCancellation(client, recordPath)
}

/**
 * Check that captured application diagnostics omit fixture secrets and private metadata.
 *
 * @param stderr - Complete child log text.
 * @returns No value.
 */
const expectPrivateValuesOmitted = (stderr: string): void => {
  expect(stderr).toContain('tool.completed')
  for (const value of [
    YTF.API_KEY.DUMMY,
    'fixture-secret',
    'fixture-write-refresh',
    'playlist-test-write',
    'https://youtube.googleapis.com/',
    'fixture-private-title',
    'fixture-private-notes',
    'fixture-original-title',
    'fixture-translated-title',
    'fixture-translated-notes',
    'fixture-upstream-private',
    '@MissingChannel',
    'item-unknown',
  ]) {
    expect(stderr).not.toContain(value)
  }
}

describe('playlist management over MCP', () => {
  it.each(
    caseRows(playlistManagementSuite.cases.calls, {
      stdio: 'stdio',
      legacy: '2025-11-25',
      modern: '2026-07-28',
    } as const),
  )(
    '$name',
    async ({ data: protocol }) => {
      await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-management-e2e-'))
      const recordPath = join(directory.path, 'record.json')
      const requestsPath = join(directory.path, 'requests.jsonl')
      const identity = { name: 'management-client', version: '1.0.0' }
      if (protocol === 'stdio') {
        const client = new Client(identity)
        const transport = new StdioClientTransport({
          command: process.execPath,
          args: [
            '--enable-source-maps',
            '--import',
            new URL('../fixtures/playlistGoogle.ts', import.meta.url).href,
            entrypoint,
          ],
          env: {
            LOG_LEVEL: 'debug',
            YOUTUBE_API_KEY: YTF.API_KEY.DUMMY,
            PLAYLIST_TEST_RECORD: recordPath,
            PLAYLIST_TEST_REQUESTS: requestsPath,
          },
          stderr: 'pipe',
        })
        let stderr = ''
        transport.stderr?.on('data', (chunk: Buffer) => {
          stderr += chunk.toString()
        })
        try {
          await client.connect(transport, requestOptions)
          await exercisePlaylistManagement(client, recordPath, requestsPath)
        } finally {
          try {
            await client.close()
          } finally {
            await transport.close()
          }
        }
        expectPrivateValuesOmitted(stderr)
        return
      }

      const server = startHttpProcess({
        playlistRecordPath: recordPath,
        playlistRequestsPath: requestsPath,
      })
      const client = new Client(identity, {
        versionNegotiation: { mode: protocol === '2025-11-25' ? 'legacy' : { pin: protocol } },
      })
      try {
        await client.connect(
          new StreamableHTTPClientTransport(await server.endpoint()),
          requestOptions,
        )
        // Check every POST after negotiation, including tools/list and tools/call.
        await writeFile(requestsPath + '.protocol', '')
        await exercisePlaylistManagement(client, recordPath, requestsPath)
        const versions = (await readFile(requestsPath + '.protocol', 'utf8')).trimEnd().split('\n')
        expect(new Set(versions)).toStrictEqual(new Set([protocol]))
      } finally {
        try {
          await client.close()
        } finally {
          await server.dispose()
        }
      }
      expectPrivateValuesOmitted(server.stderr)
    },
    30_000,
  )
})
