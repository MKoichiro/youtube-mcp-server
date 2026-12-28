import { spawnSync } from 'node:child_process'
import { mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { assert, describe, expect, it } from 'vitest'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { SERVER_INFO } from '#src/serverInfo'
import { httpSuite } from '#test/cases/e2e/http'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { parseHttpRecords, startHttpProcess } from '#test/fixtures/httpProcess'
import { publishedNames, publishedToolAnnotations } from '#test/fixtures/publishedTools'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeVideoHttpServer } from '#test/fixtures/youtubeVideoHttpServer'
import { expectSubtitleTools } from '#test/helpers/expectSubtitleTools'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const cases = httpSuite.cases
const entrypoint = fileURLToPath(new URL('../../dist/src/index.js', import.meta.url))
const requestOptions = { timeout: 3_000 }
// Allow time to connect to and call a newly started child process. This is a test timeout.
const startupRequestOptions = { timeout: 15_000 }

/**
 * Check discovery and the existing tools before linking, with a read-only grant, and with a writable grant.
 * @param client - MCP client connected to the built CLI.
 * @param recordPath - Path to the child process's dummy store record, created by the parent test.
 * @param protocol - MCP version used for the transport-specific video information result shape.
 * @returns The tools advertised by the initial list request, after all checks finish.
 */
const expectPlaylistToolContract = async (
  client: Client,
  recordPath: string,
  protocol: '2025-11-25' | '2026-07-28',
) => {
  const result = await client.listTools(undefined, requestOptions)
  expect(result.tools).toHaveLength(publishedNames.length)
  expect(
    Object.fromEntries(result.tools.map(({ name, annotations }) => [name, annotations])),
  ).toEqual(publishedToolAnnotations)
  expect(result.tools.find(({ name }) => name === 'list-playlist-items')).toMatchObject({
    inputSchema: {
      properties: {
        match: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 10 },
      },
    },
    outputSchema: { type: 'object' },
  })
  const input = 'not-a-valid-video'
  const inputError = {
    code: 2001,
    message: 'Expected a YouTube video URL or an 11-character video ID.',
  }
  const invalidVideo = await client.callTool(
    { name: 'get-video-info', arguments: { videos: [{ video: input }] } },
    requestOptions,
  )
  const rows = [{ input, result: null, error: inputError }]
  expect(invalidVideo.isError).toBe(false)
  expect(invalidVideo.structuredContent).toStrictEqual(
    protocol === '2025-11-25' ? { result: rows } : rows,
  )
  expect(invalidVideo.content).toStrictEqual([{ type: 'text', text: JSON.stringify(rows) }])

  expectSubtitleTools(result.tools)
  const invalidList = await client.callTool(
    { name: 'list-video-subtitles', arguments: { video: input } },
    requestOptions,
  )
  expectMcpErrorContaining(invalidList, '[2001]')
  const invalidTranscript = await client.callTool(
    { name: 'get-video-transcript', arguments: { video: input } },
    requestOptions,
  )
  expectMcpErrorContaining(invalidTranscript, `${inputError.message} [2001]`)
  const transcript = 'get-video-transcript'
  for (const request of [
    { name: 'list-video-subtitles', arguments: { video: input, languages: ['en'] } },
    { name: transcript, arguments: { video: input, cursor: 'bad' } },
    { name: transcript, arguments: { cursor: 'bad', subtitleType: 'manual' } },
    { name: transcript, arguments: { video: input, languages: ['en', 'und'] } },
  ]) {
    expectMcpErrorContaining(
      await client.callTool(request, requestOptions),
      'Input validation error:',
    )
  }
  expectMcpErrorContaining(
    await client.callTool({ name: transcript, arguments: { cursor: 'bad' } }, requestOptions),
    '[2006]',
  )
  expectMcpErrorContaining(
    await client.callTool(
      {
        name: transcript,
        arguments: { video: input, languages: ['en', 'ja'], subtitleType: 'automatic' },
      },
      requestOptions,
    ),
    '[2001]',
  )
  const playlist = 'PL-test'
  const video = YTF.VIDEO_ID.DEFAULT
  const loginError = {
    code: 3201,
    message: 'Google connection required. Run youtube-mcp-server auth login --client-file <path>.',
  }
  const liked = await client.callTool(
    { name: 'list-my-liked-videos', arguments: {} },
    requestOptions,
  )
  expectMcpErrorContaining(liked, `${loginError.message} [3201]`)
  const unlinkedWrites = [
    {
      name: 'create-playlist',
      arguments: { title: 'Review' },
      body: { status: 'notExecuted', playlistId: null, playlistUrl: null, error: loginError },
    },
    {
      name: 'add-videos-to-playlist',
      arguments: { playlist, videos: [video] },
      body: {
        playlistId: playlist,
        playlistUrl: `https://www.youtube.com/playlist?list=${playlist}`,
        items: [{ input: video, status: 'notExecuted', playlistItemId: null, error: null }],
        stopReason: loginError,
      },
    },
  ]
  for (const { name, arguments: args, body } of unlinkedWrites) {
    const call = await client.callTool({ name, arguments: args }, requestOptions)
    expect(call.isError).toBe(true)
    expect(call.structuredContent).toStrictEqual(body)
    expect(call.content).toStrictEqual([{ type: 'text', text: JSON.stringify(body) }])
  }

  const tools = [
    {
      name: 'list-my-playlists',
      input: {},
      field: 'playlists',
      pageFields: {},
      rows: [
        { playlistId: playlist, title: 'Private list', itemCount: 2 },
        { playlistId: 'PL-other', title: 'Other list', itemCount: 0 },
      ],
    },
    {
      name: 'list-playlist-items',
      input: { playlist },
      field: 'items',
      pageFields: { playlistId: playlist },
      rows: [
        {
          playlistItemId: 'private-entry',
          playlistPosition: 1,
          videoId: '01234567890',
          title: 'First',
        },
        { playlistItemId: null, playlistPosition: null, videoId: null, title: 'Second' },
      ],
    },
  ] as const

  for (const { name, input } of tools) {
    for (const pageSize of [0, 51, -1, 1.5, '1']) {
      const invalid = await client.callTool(
        { name, arguments: { ...input, pageSize } },
        requestOptions,
      )
      expectMcpErrorContaining(invalid, 'Input validation error:')
    }
    const mixed = await client.callTool(
      { name, arguments: { cursor: 'previous', pageSize: 1 } },
      requestOptions,
    )
    expectMcpErrorContaining(mixed, 'Input validation error:')
    const unconnected = await client.callTool({ name, arguments: input }, requestOptions)
    expectMcpErrorContaining(unconnected, 'auth login --client-file <path>. [3201]')
  }
  const mixedPlaylist = await client.callTool(
    { name: 'list-playlist-items', arguments: { playlist, cursor: 'previous' } },
    requestOptions,
  )
  expectMcpErrorContaining(mixedPlaylist, 'Input validation error:')

  const publicPlaylistId = 'PL-public'
  const publicFirst = await client.callTool(
    {
      name: 'list-playlist-items',
      arguments: {
        playlist: 'https://www.youtube.com/playlist?list=' + publicPlaylistId,
        pageSize: 1,
      },
    },
    requestOptions,
  )
  expect(publicFirst.isError).toBe(false)
  const publicContent = publicFirst.structuredContent
  assert(
    typeof publicContent === 'object' && publicContent !== null && 'nextCursor' in publicContent,
  )
  const cursor = publicContent.nextCursor
  assert(typeof cursor === 'string')
  expect(publicContent).toStrictEqual({
    playlistId: publicPlaylistId,
    items: [
      {
        playlistItemId: 'public-entry',
        playlistPosition: null,
        videoId: '00000000001',
        title: 'Public first',
      },
    ],
    nextCursor: cursor,
  })
  expect(publicFirst.content).toStrictEqual([{ type: 'text', text: JSON.stringify(publicContent) }])
  const matchWithCursor = await client.callTool(
    { name: 'list-playlist-items', arguments: { cursor, match: [video] } },
    requestOptions,
  )
  expectMcpErrorContaining(matchWithCursor, 'Input validation error:')

  const filtered = await client.callTool(
    {
      name: 'list-playlist-items',
      arguments: { playlist: 'PL-match', match: [video, 'abc', 'https://youtu.be/' + video] },
    },
    requestOptions,
  )
  expect(filtered.isError).toBe(false)
  expect(filtered.structuredContent).toStrictEqual({
    playlistId: 'PL-match',
    items: [{ playlistItemId: 'matched-entry', playlistPosition: 3, videoId: video, title: null }],
    nextCursor: null,
    inputErrors: [
      {
        input: 'abc',
        error: { code: 2001, message: 'Expected a YouTube video URL or an 11-character video ID.' },
      },
    ],
  })
  expect(filtered.content).toStrictEqual([
    { type: 'text', text: JSON.stringify(filtered.structuredContent) },
  ])

  const publicLast = await client.callTool(
    { name: 'list-playlist-items', arguments: { cursor } },
    requestOptions,
  )
  expect(publicLast.isError).toBe(false)
  expect(publicLast.structuredContent).toStrictEqual({
    playlistId: publicPlaylistId,
    items: [
      { playlistItemId: null, playlistPosition: 2, videoId: '00000000002', title: 'Public second' },
    ],
    nextCursor: null,
  })

  expect(publicLast.content).toStrictEqual([
    { type: 'text', text: JSON.stringify(publicLast.structuredContent) },
  ])

  const ready = {
    version: 1,
    status: 'ready',
    activeChannelId: 'channel-a',
    clientConfig: { clientId: 'fixture-id', clientSecret: 'fixture-secret' },
    channels: [{ channelId: 'channel-a', displayName: 'A', refreshToken: 'fixture-refresh' }],
  } satisfies AuthStoreState
  await writeFile(recordPath, JSON.stringify(ready), { flag: 'wx' })

  for (const { name, input, field, pageFields, rows } of tools) {
    const fullPage = { ...pageFields, [field]: rows, nextCursor: null }
    for (const args of [input, { ...input, pageSize: 50 }]) {
      const page = await client.callTool({ name, arguments: args }, requestOptions)
      expect(page.isError).toBe(false)
      expect(page.structuredContent).toEqual(fullPage)
    }

    const first = await client.callTool(
      { name, arguments: { ...input, pageSize: 1 } },
      requestOptions,
    )
    expect(first.isError).toBe(false)
    const content = first.structuredContent
    assert(typeof content === 'object' && content !== null && 'nextCursor' in content)
    const cursor = content.nextCursor
    assert(typeof cursor === 'string')
    expect(content).toEqual({ ...pageFields, [field]: [rows[0]], nextCursor: cursor })
    const last = await client.callTool({ name, arguments: { cursor } }, requestOptions)
    expect(last.isError).toBe(false)
    expect(last.structuredContent).toEqual({ ...pageFields, [field]: [rows[1]], nextCursor: null })
  }

  const name = 'list-playlist-items'
  const url = 'https://www.youtube.com/playlist?list=' + playlist + '&si=share'
  const fromUrl = await client.callTool({ name, arguments: { playlist: url } }, requestOptions)
  const fromId = await client.callTool({ name, arguments: { playlist } }, requestOptions)
  expect(fromUrl.isError).toBe(false)
  expect(fromUrl.structuredContent).toEqual(fromId.structuredContent)
  const noId = await client.callTool(
    { name, arguments: { playlist: 'https://www.youtube.com/playlist?si=share' } },
    requestOptions,
  )
  expectMcpErrorContaining(noId, '[2007]')

  const writable = {
    ...ready,
    channels: ready.channels.map((channel) => ({
      ...channel,
      refreshToken: 'fixture-write-refresh',
    })),
  } satisfies AuthStoreState
  await writeFile(recordPath, JSON.stringify(writable))
  const createdPlaylist = 'PL-created'
  const createdUrl = `https://www.youtube.com/playlist?list=${createdPlaylist}`
  const linkedCalls = [
    {
      name: 'list-my-liked-videos',
      arguments: {},
      body: {
        playlistId: 'LL-test',
        items: [{ videoId: video, title: 'Liked video' }],
        nextCursor: null,
      },
    },
    {
      name: 'create-playlist',
      arguments: { title: 'Review' },
      body: {
        status: 'created',
        playlistId: createdPlaylist,
        playlistUrl: createdUrl,
        error: null,
      },
    },
    {
      name: 'add-videos-to-playlist',
      arguments: { playlist: createdPlaylist, videos: [video] },
      body: {
        playlistId: createdPlaylist,
        playlistUrl: createdUrl,
        items: [{ input: video, status: 'added', playlistItemId: 'item-created', error: null }],
        stopReason: null,
      },
    },
  ]
  for (const { name, arguments: args, body } of linkedCalls) {
    const call = await client.callTool({ name, arguments: args }, requestOptions)
    expect(call.isError).toBe(false)
    expect(call.structuredContent).toStrictEqual(body)
    expect(call.content).toStrictEqual([{ type: 'text', text: JSON.stringify(body) }])
  }
  return result.tools
}

/**
 * Run the common entry point and collect output for cases that stop at configuration validation.
 *
 * @param args - Arguments passed after the server entry point.
 * @param env - Environment overrides for this child process. Defaults to none.
 * @returns The spawn result with status, signal and captured output.
 */
const runEntrypoint = (args: string[], env: NodeJS.ProcessEnv = {}) =>
  spawnSync(process.execPath, ['--enable-source-maps', entrypoint, ...args], {
    env: {
      ...getDefaultEnvironment(),
      NODE_OPTIONS: '',
      LOG_LEVEL: 'info',
      YOUTUBE_API_KEY: YTF.API_KEY.DUMMY,
      ...env,
    },
    encoding: 'utf8',
    timeout: 15_000,
  })

describe('HTTP and common CLI startup', { timeout: 20_000 }, () => {
  // Reject invalid CLI arguments before reading configuration or starting the server and keep stdout clear.
  it.each(
    caseRows(cases.invalidArguments, {
      unknown: ['--unknown'],
      missing: ['--transport'],
      invalid: ['--transport', 'smtp'],
      positional: ['http'],
    }),
  )('$name', ({ data: args }) => {
    const result = runEntrypoint(args)
    const records = parseHttpRecords(result.stderr)

    expect(result.error).toBeUndefined()
    expect(result.status).toBe(1)
    expect(result.signal).toBeNull()
    expect(result.stdout).toBe('')
    expect(records).toEqual([
      expect.objectContaining({ event: 'server.startup_failed', reason: 'INVALID_ARGUMENTS' }),
    ])
    expect(records[0]).not.toHaveProperty('error')
    expect(result.stderr).not.toContain(YTF.API_KEY.DUMMY)
  })

  // Preserve the HTTP configuration error code and close the logger before opening a listener.
  it.each(
    caseRows(cases.invalidConfiguration, {
      apiKey: { env: { YOUTUBE_API_KEY: undefined }, code: 1001, fieldName: undefined },
      port: { env: { HTTP_PORT: '0' }, code: 1002, fieldName: 'HTTP_PORT' },
      hosts: {
        env: { HTTP_ALLOWED_HOSTS: 'https://invalid.example' },
        code: 1002,
        fieldName: 'HTTP_ALLOWED_HOSTS',
      },
      origins: {
        env: { HTTP_ALLOWED_ORIGINS: '*' },
        code: 1002,
        fieldName: 'HTTP_ALLOWED_ORIGINS',
      },
    }),
  )('$name', ({ data: { env, code, fieldName } }) => {
    const result = runEntrypoint(['--transport', 'http'], env)
    const records = parseHttpRecords(result.stderr)

    expect(result.error).toBeUndefined()
    expect(result.status).toBe(1)
    expect(result.signal).toBeNull()
    expect(result.stdout).toBe('')
    expect(records.map((record) => record.event)).toEqual([
      'server.startup_failed',
      'server.stopping',
    ])
    expect(records[0]).toMatchObject({ error: { code } })
    if (fieldName !== undefined) {
      expect(records[0]).toMatchObject({ variables: { fieldName } })
    }
    expect(result.stderr).not.toContain(YTF.API_KEY.DUMMY)
  })

  // Run the CLI on an occupied port and check that the runner reports Node's listen failure as error 9003.
  it(caseTitle(cases.occupiedPort), async () => {
    const listener = await createYoutubeVideoHttpServer()
    try {
      const result = runEntrypoint(['--transport', 'http'], {
        HTTP_PORT: new URL(listener.rootUrl).port,
      })
      const records = parseHttpRecords(result.stderr)

      expect(result.error).toBeUndefined()
      expect(result.status).toBe(1)
      expect(result.signal).toBeNull()
      expect(result.stdout).toBe('')
      expect(records.map((record) => record.event)).toEqual([
        'server.starting',
        'server.startup_failed',
        'server.stopping',
      ])
      expect(records[1]).toMatchObject({
        error: {
          name: 'HTTP_SERVER_ERROR',
          code: 9003,
          message: 'An HTTP server error occurred.',
          externalCause: { code: 'EADDRINUSE' },
        },
      })
      expect(records[2]).toMatchObject({ reason: 'HTTP_SERVER_ERROR', exitCode: 1 })
      expect(result.stderr).not.toContain(YTF.API_KEY.DUMMY)
    } finally {
      await listener.close()
    }
  })

  // server.test.ts covers the default stdio transport. Exercise explicit selection here.
  it(caseTitle(cases.explicitStdio), async () => {
    await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-mcp-playlists-'))
    const recordPath = join(directory.path, 'record.json')
    const client = new Client({ name: 'explicit-stdio-e2e', version: '1.0.0' })
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [
        '--enable-source-maps',
        '--import',
        new URL('../fixtures/playlistGoogle.ts', import.meta.url).href,
        entrypoint,
        '--transport',
        'stdio',
      ],
      env: {
        YOUTUBE_API_KEY: YTF.API_KEY.DUMMY,
        PLAYLIST_TEST_RECORD: recordPath,
        HTTP_PORT: 'invalid',
        HTTP_ALLOWED_HOSTS: '*',
        HTTP_ALLOWED_ORIGINS: '*',
      },
      stderr: 'pipe',
    })
    try {
      await client.connect(transport, { timeout: 15_000 })
      await expectPlaylistToolContract(client, recordPath, '2025-11-25')
    } finally {
      try {
        await client.close()
      } finally {
        await transport.close()
      }
    }
  })

  // Verify CLI selection and HTTP runner wiring over an actual MCP connection.
  it.each([
    { name: caseTitle(cases.commonEntrypoint), protocol: '2025-11-25' },
    { name: caseTitle(cases.modernPlaylistContract), protocol: '2026-07-28' },
  ] as const)('$name', async ({ protocol }) => {
    await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-mcp-playlists-'))
    const recordPath = join(directory.path, 'record.json')
    const server = startHttpProcess({ playlistRecordPath: recordPath })
    const client = new Client(
      { name: 'http-entrypoint-e2e', version: '1.0.0' },
      { versionNegotiation: { mode: protocol === '2025-11-25' ? 'legacy' : { pin: protocol } } },
    )
    try {
      const endpoint = await server.endpoint()
      await client.connect(new StreamableHTTPClientTransport(endpoint), { timeout: 15_000 })
      const tools = await expectPlaylistToolContract(client, recordPath, protocol)
      const tool = tools.find((entry) => entry.name === 'get-video-info')

      expect(client.getServerVersion()).toMatchObject({
        name: SERVER_INFO.NAME,
        version: SERVER_INFO.VERSION,
      })
      expect(tool?.inputSchema).toMatchObject({
        type: 'object',
        required: ['videos'],
        properties: { videos: { type: 'array' } },
      })
      expect(tool?.outputSchema).toMatchObject({
        type: protocol === '2025-11-25' ? 'object' : 'array',
      })
      const records = await server.waitForRecords('server.started', 1)
      expect(records[0]).toMatchObject({
        variables: { host: '127.0.0.1', port: Number(endpoint.port), path: '/mcp' },
      })
      expect(server.stdout).toBe('')
      await client.close()
      server.child.kill('SIGTERM')
      expect(await server.waitForExit()).toEqual({ code: 143, signal: null })
    } finally {
      try {
        await client.close()
      } finally {
        await server.dispose()
      }
    }
  })

  // Point the SDK at a local HTTP server for data retrieval.
  it(caseTitle(cases.videoInformation), async () => {
    const youtubeServer = await createYoutubeVideoHttpServer()
    const server = startHttpProcess({ mode: 'youtube', rootUrl: youtubeServer.rootUrl })
    const client = new Client({ name: 'http-video-e2e', version: '1.0.0' })
    try {
      await client.connect(new StreamableHTTPClientTransport(await server.endpoint()), {
        timeout: 15_000,
      })
      await client.listTools(undefined, requestOptions)
      const video = `https://www.youtube.com/shorts/${YTF.VIDEO_ID.DEFAULT}`
      const result = await client.callTool(
        {
          name: 'get-video-info',
          arguments: { videos: [{ video }] },
        },
        requestOptions,
      )
      const expectedVideoInfo = {
        videoId: YTF.VIDEO_ID.DEFAULT,
        title: 'E2E video',
        channelId: 'test-channel-id',
        channelTitle: 'E2E channel',
        description: 'E2E description.',
        descriptionTruncated: false,
        publishedAt: '2026-01-02T03:04:05.000Z',
        durationSeconds: 90,
        thumbnails: [{ url: 'https://example.com/default.jpg', width: 120, height: 90 }],
        normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
        // The fixture represents a regular video and includes statistics, captions and a default language.
        statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
        hasManualCaptions: false,
        defaultLanguage: 'en',
        defaultAudioLanguage: 'en',
        liveStatus: 'none',
        liveStreamingDetails: {
          scheduledStartTime: null,
          actualStartTime: null,
          actualEndTime: null,
        },
        // The child process has its own clock, so check only the timestamp's string type.
        retrievedAt: expect.any(String) as unknown,
      }
      const expected = [{ input: video, result: expectedVideoInfo, error: null }]
      expect(result.isError).toBe(false)
      expect(result.structuredContent).toEqual({ result: expected })
      const { result: items } = result.structuredContent as { result: unknown }
      expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(items) }])
      expect(youtubeServer.requests).toHaveLength(1)
      expect(youtubeServer.requests[0]?.url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
      expect(await server.waitForRecords('tool.completed', 1)).toEqual([
        expect.objectContaining({ outcome: 'success' }),
      ])
      expect(server.stdout).toBe('')
      expect(server.stderr).not.toContain(YTF.API_KEY.DUMMY)
      expect(server.stderr).not.toContain('E2E description.')
      await client.close()
      server.child.kill('SIGTERM')
      expect(await server.waitForExit()).toEqual({ code: 143, signal: null })
    } finally {
      try {
        await client.close()
      } finally {
        await server.dispose()
        await youtubeServer.close()
      }
    }
  })

  // Check that per-input options and language reach the HTTP server under both protocol versions.
  it.each(
    caseRows(cases.appliedOptions, {
      legacy: 'legacy' as const,
      modern: { pin: '2026-07-28' } as const,
    }),
  )(
    '$name',
    async ({ data: mode }) => {
      const youtubeServer = await createYoutubeVideoHttpServer()
      const server = startHttpProcess({ mode: 'youtube', rootUrl: youtubeServer.rootUrl })
      const client = new Client(
        { name: 'http-options-e2e', version: '1.0.0' },
        { versionNegotiation: { mode } },
      )
      try {
        await client.connect(
          new StreamableHTTPClientTransport(await server.endpoint()),
          startupRequestOptions,
        )
        // List tools first so the client learns the output schema.
        await client.listTools(undefined, startupRequestOptions)
        const result = await client.callTool(
          {
            name: 'get-video-info',
            arguments: {
              videos: [
                {
                  video: YTF.VIDEO_ID.DEFAULT,
                  localOptions: { descriptionMaxChars: 3, tags: true },
                },
                { video: YTF.VIDEO_ID.DEFAULT, localOptions: { descriptionMaxChars: 0 } },
              ],
              globalOptions: { language: 'ja' },
            },
          },
          startupRequestOptions,
        )

        const commonInfo = {
          videoId: YTF.VIDEO_ID.DEFAULT,
          title: 'E2E 動画',
          channelId: 'test-channel-id',
          channelTitle: 'E2E channel',
          publishedAt: '2026-01-02T03:04:05.000Z',
          durationSeconds: 90,
          thumbnails: [{ url: 'https://example.com/default.jpg', width: 120, height: 90 }],
          normalizedVideoUrl: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
          // The fixture represents a regular video and includes statistics, captions and a default language.
          statistics: { viewCount: '12345', likeCount: '678', commentCount: '90' },
          hasManualCaptions: false,
          defaultLanguage: 'en',
          defaultAudioLanguage: 'en',
          liveStatus: 'none',
          liveStreamingDetails: {
            scheduledStartTime: null,
            actualStartTime: null,
            actualEndTime: null,
          },
          // The child process has its own clock, so check only the timestamp's string type.
          retrievedAt: expect.any(String) as unknown,
        }
        // For the older protocol the SDK wraps structured arrays in a result property.
        const items =
          mode === 'legacy'
            ? (result.structuredContent as { result: unknown }).result
            : result.structuredContent

        expect(result.isError).toBe(false)
        expect(items).toEqual([
          {
            input: YTF.VIDEO_ID.DEFAULT,
            result: {
              ...commonInfo,
              description: 'E2E',
              descriptionTruncated: true,
              tags: ['e2e-tag'],
            },
            error: null,
          },
          { input: YTF.VIDEO_ID.DEFAULT, result: commonInfo, error: null },
        ])
        expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(items) }])
        expect(youtubeServer.requests).toHaveLength(1)
        expect(youtubeServer.requests[0]?.url.searchParams.getAll('hl')).toEqual(['ja'])
      } finally {
        try {
          await client.close()
        } finally {
          await server.dispose()
          await youtubeServer.close()
        }
      }
    },
    30_000,
  )
})
