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
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeVideoHttpServer } from '#test/fixtures/youtubeVideoHttpServer'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const cases = httpSuite.cases
const entrypoint = fileURLToPath(new URL('../../dist/src/index.js', import.meta.url))
const requestOptions = { timeout: 3_000 }
// 起動直後の子プロセスへ接続して呼び出す試験の上限．API の性能要件ではない．
const startupRequestOptions = { timeout: 15_000 }

/**
 * 両接続方式で，未連携の公開，入力の境界，連携直後の取得を照合する．
 * @param client - 構築済みの CLI に接続した MCP クライアント．
 * @param recordPath - 親のテストだけが作成する，子プロセスのダミー保管記録のパス．
 * @returns 照合を終えた時点で，最初の一覧取得で公開された Tool を返す．
 */
const expectPlaylistToolContract = async (client: Client, recordPath: string) => {
  const result = await client.listTools(undefined, requestOptions)
  expect(result.tools.map((tool) => tool.name).sort()).toEqual([
    'get-video-info',
    'get-video-transcript',
    'list-my-playlists',
    'list-playlist-items',
  ])
  const playlist = 'PL-test'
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
        { videoId: '01234567890', title: 'First' },
        { videoId: null, title: 'Second' },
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
  return result.tools
}

/** 実際の共通入口を起動し，設定検証だけで終了するケースの出力を回収する． */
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
  // CLI の誤りは設定読み取りやサーバー起動より前に拒否し，stdout を汚さない．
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

  // HTTP の設定エラーは番号を維持し，待受を始めずにログを終了する．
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

  // 占有中の実ポートへ通常 CLI を起動し，Node の開始失敗が runner の 9003 に届く．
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

  // 既定の stdio 回帰は既存 server.test.ts が担当し，ここでは明示選択を確認する．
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
      await expectPlaylistToolContract(client, recordPath)
    } finally {
      try {
        await client.close()
      } finally {
        await transport.close()
      }
    }
  })

  // 通常入口の CLI 選択と HTTP runner の配線を，実際の MCP 接続で確認する．
  it(caseTitle(cases.commonEntrypoint), async () => {
    await using directory = await mkdtempDisposable(join(tmpdir(), 'youtube-mcp-playlists-'))
    const recordPath = join(directory.path, 'record.json')
    const server = startHttpProcess({ playlistRecordPath: recordPath })
    const client = new Client({ name: 'http-entrypoint-e2e', version: '1.0.0' })
    try {
      const endpoint = await server.endpoint()
      await client.connect(new StreamableHTTPClientTransport(endpoint), { timeout: 15_000 })
      const tools = await expectPlaylistToolContract(client, recordPath)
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
      expect(tool?.outputSchema).toMatchObject({ type: 'object' })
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

  // データ取得では実 SDK をローカル HTTP へ向け，外部 YouTube には接続しない．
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
        // fixture の動画は配信ではない通常の動画で，統計・字幕・既定言語の値を返す．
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
        // 別プロセスの現在時刻は固定できないので，文字列であることだけを確認する．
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

  // オプション：新旧のプロトコルで，入力ごとの設定と言語の指定が HTTP のサーバーまで届く．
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
        // 一覧取得で，クライアントにも出力スキーマを認識させる．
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
          // fixture の動画は配信ではない通常の動画で，統計・字幕・既定言語の値を返す．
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
          // 別プロセスの現在時刻は固定できないので，文字列であることだけを確認する．
          retrievedAt: expect.any(String) as unknown,
        }
        // 旧プロトコルでは，SDK が配列の構造化データを result キーで包む．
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
