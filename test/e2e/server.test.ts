import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'

import { Client } from '@modelcontextprotocol/client'
import { getDefaultEnvironment, StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { SERVER_INFO } from '#src/serverInfo'
import { serverSuite } from '#test/cases/e2e/server'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createConcurrentYoutubeHttpServer } from '#test/fixtures/concurrentYoutubeHttpServer'
import { YTF } from '#test/fixtures/youtube'
import type { YoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { createYoutubeVideoHttpServer } from '#test/fixtures/youtubeVideoHttpServer'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'
import { createVideoUrl } from '#test/helpers/youtube'

const cases = serverSuite.cases

const serverPath = fileURLToPath(new URL('../../dist/src/index.js', import.meta.url))
const fixturePath = fileURLToPath(new URL('../fixtures/startStdioServer.ts', import.meta.url))
const requestOptions = { timeout: 3_000 }
// 起動直後の子プロセスへ接続して呼び出す試験の上限．API の性能要件ではない．
const startupRequestOptions = { timeout: 15_000 }

/** 改行まで出力された JSON ログを読み，未完の末尾は次の確認へ回す． */
const parseRecords = (output: string): Record<string, unknown>[] =>
  output
    .split('\n')
    .slice(0, -1)
    .map((line) => JSON.parse(line) as Record<string, unknown>)

describe('MCP server over stdio', () => {
  let client: Client
  let transport: StdioClientTransport | undefined
  let youtubeServer: YoutubeHttpServer | undefined
  let stderr: string

  beforeEach(async () => {
    client = new Client({ name: 'youtube-mcp-e2e', version: '1.0.0' })
    youtubeServer = await createYoutubeVideoHttpServer()
    transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--enable-source-maps', fixturePath, youtubeServer.rootUrl],
      // 前後の空白を除去してから API キーを登録・送信する起動時の契約も確認する．
      env: { YOUTUBE_API_KEY: ` \t${YTF.API_KEY.DUMMY}\n `, LOG_LEVEL: 'info' },
      stderr: 'pipe',
    })

    stderr = ''
    const serverStderr = transport.stderr
    if (!(serverStderr instanceof Readable)) {
      throw new Error('Expected the server stderr to be a readable stream.')
    }
    // 日本語などの文字がチャンク境界で分割されても，完全な文字として受け取る．
    serverStderr.setEncoding('utf8').on('data', (chunk: string) => {
      stderr += chunk
    })

    try {
      await client.connect(transport, { timeout: 15_000 })
    } catch (error) {
      throw new Error(`Failed to connect to the test server.\n${stderr}`, { cause: error })
    }
  }, 20_000)

  afterEach(async () => {
    try {
      await client.close()
    } finally {
      try {
        await transport?.close()
      } finally {
        await youtubeServer?.close()
      }
    }
  }, 10_000)

  // 正常：stdio 接続したサーバーから，get-video-info と入出力スキーマが公開されることを確認する．
  it(
    caseTitle(cases.publishedSchemas),
    async () => {
      // サーバー名が一致し，video を必須文字列とする入力スキーマとオブジェクト型の出力スキーマが取得できる．
      const packageInfo = JSON.parse(
        readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
      ) as { name: string; version: string }
      expect(SERVER_INFO).toEqual({ NAME: packageInfo.name, VERSION: packageInfo.version })
      expect(client.getServerVersion()).toMatchObject({
        name: SERVER_INFO.NAME,
        version: SERVER_INFO.VERSION,
      })
      await expect.poll(() => parseRecords(stderr)).toHaveLength(1)
      expect(parseRecords(stderr)[0]).toMatchObject({
        name: SERVER_INFO.NAME,
        serverVersion: SERVER_INFO.VERSION,
      })

      const result = await client.listTools(undefined, requestOptions)
      const tool = result.tools.find((entry) => entry.name === 'get-video-info')

      expect(tool).toBeDefined()
      expect(tool?.inputSchema).toMatchObject({
        type: 'object',
        required: ['videos'],
        properties: { videos: { type: 'array' } },
      })
      expect(tool?.outputSchema).toMatchObject({ type: 'object' })
      expect(youtubeServer?.requests).toHaveLength(0)
    },
    10_000,
  )

  // 正常：動画 URL を MCP 経由で渡し，サーバープロセスから整形済みの動画情報を取得できることを確認する．
  it(
    caseTitle(cases.videoInformation),
    async () => {
      // 一覧取得で，クライアントにも出力スキーマを認識させる．
      await client.listTools(undefined, requestOptions)

      const video = createVideoUrl({ format: 'shortened', startAtSeconds: 90 })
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

      // isError が false になり，期待する動画情報が構造化データと同内容の JSON テキストで返る．
      // 既定の接続では，SDK が配列の構造化データを result キーで包む．
      expect(result.isError).toBe(false)
      expect(result.structuredContent).toEqual({ result: expected })
      const { result: items } = result.structuredContent as { result: unknown }
      expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(items) }])

      // info では Tool の結果だけを記録し，API の途中経過や取得内容は含めない．
      await expect.poll(() => parseRecords(stderr)).toHaveLength(2)
      expect(parseRecords(stderr).map((record) => record.event)).toEqual([
        'server.starting',
        'tool.completed',
      ])
      expect(parseRecords(stderr)[1]).toMatchObject({
        outcome: 'success',
        logContextId: expect.any(String) as unknown,
        toolName: 'get-video-info',
        durationMs: expect.any(Number) as unknown,
        source: {
          file: expect.stringMatching(/(?:^|\/)src\/tools\/runTool\.ts$/) as unknown,
          line: expect.any(Number) as unknown,
          column: expect.any(Number) as unknown,
        },
        stack: expect.stringContaining('src/tools/runTool.ts:') as unknown,
      })
      expect(stderr).not.toContain(YTF.API_KEY.DUMMY)
      expect(stderr).not.toContain('E2E description.')
      expect(youtubeServer?.requests).toHaveLength(1)
      expect(youtubeServer?.requests[0]?.url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
    },
    10_000,
  )

  // 複数動画：別プロセスのサーバーが，一回の API 要求で入力順の結果を返すことを確認する．
  it(
    caseTitle(cases.multipleVideos),
    async () => {
      const result = await client.callTool(
        {
          name: 'get-video-info',
          arguments: {
            videos: [
              { video: YTF.VIDEO_ID.DEFAULT },
              { video: 'not-a-valid-video' },
              { video: YTF.VIDEO_ID.MISSING },
              { video: YTF.VIDEO_ID.DEFAULT },
            ],
          },
        },
        requestOptions,
      )

      const { result: items } = result.structuredContent as {
        result: {
          input: string
          result: { title: string } | null
          error: { code: number } | null
        }[]
      }
      expect(result.isError).toBe(false)
      expect(
        items.map((item) => [item.input, item.result?.title ?? null, item.error?.code ?? null]),
      ).toEqual([
        [YTF.VIDEO_ID.DEFAULT, 'E2E video', null],
        ['not-a-valid-video', null, 2001],
        [YTF.VIDEO_ID.MISSING, null, null],
        [YTF.VIDEO_ID.DEFAULT, 'E2E video', null],
      ])
      expect(youtubeServer?.requests).toHaveLength(1)
      expect(youtubeServer?.requests[0]?.url.searchParams.getAll('id')).toEqual([
        YTF.VIDEO_ID.DEFAULT,
        YTF.VIDEO_ID.MISSING,
      ])
    },
    10_000,
  )

  // オプション：新旧のプロトコルで，入力ごとの設定と言語の指定が別プロセスのサーバーまで届く．
  it.each(
    caseRows(cases.appliedOptions, {
      legacy: 'legacy' as const,
      modern: { pin: '2026-07-28' } as const,
    }),
  )(
    '$name',
    async ({ data: mode }) => {
      if (youtubeServer === undefined) {
        throw new Error('Expected the YouTube HTTP fixture to be running.')
      }
      const optionsClient = new Client(
        { name: 'youtube-mcp-e2e-options', version: '1.0.0' },
        { versionNegotiation: { mode } },
      )
      const optionsTransport = new StdioClientTransport({
        command: process.execPath,
        args: ['--enable-source-maps', fixturePath, youtubeServer.rootUrl],
        env: { YOUTUBE_API_KEY: YTF.API_KEY.DUMMY, LOG_LEVEL: 'info' },
        stderr: 'ignore',
      })

      try {
        await optionsClient.connect(optionsTransport, startupRequestOptions)
        // 一覧取得で，クライアントにも出力スキーマを認識させる．
        await optionsClient.listTools(undefined, startupRequestOptions)
        const result = await optionsClient.callTool(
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
          await optionsClient.close()
        } finally {
          await optionsTransport.close()
        }
      }
    },
    30_000,
  )

  // 異常：video に数値を渡し，登録された入力スキーマによって文字列以外が拒否されることを確認する．
  it(
    caseTitle(cases.invalidInputType),
    async () => {
      const result = await client.callTool(
        { name: 'get-video-info', arguments: { videos: [{ video: 123 }] } },
        requestOptions,
      )

      // Input validation error: を含むエラーテキストが 1 件返り，structuredContent は付かない．
      expectMcpErrorContaining(result, 'Input validation error:')
      expect(youtubeServer?.requests).toHaveLength(0)
    },
    10_000,
  )

  // 準正常：不正な動画入力の後に有効な動画 ID を送り，同じ接続でリクエスト処理を継続できることを確認する．
  it(
    caseTitle(cases.continuesAfterInvalidVideo),
    async () => {
      const failed = await client.callTool(
        { name: 'get-video-info', arguments: { videos: [{ video: 'not-a-valid-video' }] } },
        requestOptions,
      )

      // 最初は要素に入力エラーの番号を返し，続く呼び出しは成功して指定した動画 ID の情報が返る．
      expect(failed.isError).toBe(false)
      expect(failed.structuredContent).toMatchObject({
        result: [{ input: 'not-a-valid-video', result: null, error: { code: 2001 } }],
      })
      expect(youtubeServer?.requests).toHaveLength(0)

      // 同じ接続・同じサーバープロセスを使い続ける．
      const recovered = await client.callTool(
        { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] } },
        requestOptions,
      )

      expect(recovered.isError).toBe(false)
      expect(recovered.structuredContent).toMatchObject({
        result: [{ result: { videoId: YTF.VIDEO_ID.DEFAULT } }],
      })
      expect(youtubeServer?.requests).toHaveLength(1)
    },
    10_000,
  )

  // 異常：API が HTTP 403 を返す動画 ID を指定し，取得失敗が MCP クライアントへ伝わることを確認する．
  it(
    caseTitle(cases.httpFailure),
    async () => {
      const result = await client.callTool(
        { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.HTTP_403 }] } },
        requestOptions,
      )

      // 権限エラー 3009 のテキストが 1 件返り，structuredContent は付かない．
      expectMcpErrorContaining(result, '[3009]')
      await expect.poll(() => parseRecords(stderr)).toHaveLength(2)
      expect(parseRecords(stderr)[1]).toMatchObject({
        event: 'tool.completed',
        outcome: 'failure',
        variables: { httpStatus: 403 },
        error: {
          name: 'YOUTUBE_PERMISSION_ERROR',
          code: 3009,
          stack: expect.any(String) as unknown,
        },
      })
      expect(stderr).not.toContain(YTF.API_KEY.DUMMY)
      expect(youtubeServer?.requests).toHaveLength(1)
    },
    20_000,
  )
})

describe('MCP server startup', { timeout: 20_000 }, () => {
  // 不正な HTTP 設定があっても，通常の stdio 入口で接続・一覧取得・終了ができる．
  it(caseTitle(cases.normalEntrypoint), async () => {
    const client = new Client({ name: 'youtube-mcp-entrypoint-test', version: '1.0.0' })
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--enable-source-maps', serverPath],
      env: {
        YOUTUBE_API_KEY: YTF.API_KEY.DUMMY,
        LOG_LEVEL: 'debug',
        HTTP_PORT: 'not-a-port',
        HTTP_ALLOWED_HOSTS: 'https://invalid.example',
        HTTP_ALLOWED_ORIGINS: '*',
      },
      stderr: 'pipe',
    })
    let stderr = ''
    let closed = false
    client.onclose = () => {
      closed = true
    }
    try {
      const serverStderr = transport.stderr
      if (!(serverStderr instanceof Readable)) {
        throw new Error('Expected the server stderr to be a readable stream.')
      }
      serverStderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
      })

      await client.connect(transport, { timeout: 15_000 })
      expect(client.getServerVersion()).toMatchObject({
        name: SERVER_INFO.NAME,
        version: SERVER_INFO.VERSION,
      })
      expect(client.getServerCapabilities()).toHaveProperty('tools')
      const result = await client.listTools(undefined, requestOptions)
      expect(result.tools.map((tool) => tool.name).sort()).toEqual([
        'get-video-info',
        'get-video-transcript',
        'list-my-playlists',
        'list-playlist-items',
      ])

      await client.close()
      await expect.poll(() => closed).toBe(true)
      await expect.poll(() => parseRecords(stderr)).toHaveLength(2)
      expect(parseRecords(stderr)).toEqual([
        expect.objectContaining({ event: 'server.starting' }),
        expect.objectContaining({
          event: 'server.stopping',
          reason: 'CONNECTION_CLOSED',
          exitCode: 0,
        }),
      ])
      expect(stderr).not.toContain(YTF.API_KEY.DUMMY)
    } finally {
      try {
        await client.close()
      } finally {
        await transport.close()
      }
    }
  })

  // 設定不足：未設定・空文字・空白だけのキーは，いずれも API を呼ばず終了コード 1 で停止する．
  it.each(
    caseRows(cases.missingApiKey, {
      missing: { apiKey: undefined },
      empty: { apiKey: '' },
      whitespaceOnly: { apiKey: ' \t\n ' },
    }),
  )(
    '$name',
    ({ data: { apiKey } }) => {
      const result = spawnSync(process.execPath, ['--enable-source-maps', serverPath], {
        // 親プロセスの API キーが設定不足のケースへ混入しないよう，環境を組み立てる．
        env: {
          ...getDefaultEnvironment(),
          LOG_LEVEL: 'info',
          ...(apiKey === undefined ? {} : { YOUTUBE_API_KEY: apiKey }),
        },
        encoding: 'utf8',
        timeout: 15_000,
      })

      // プロセス起動自体は成功し，終了コード 1 と API キー不足の標準エラー出力だけが返る．
      expect(result.error).toBeUndefined()
      expect(result.status).toBe(1)
      expect(result.stdout).toBe('')
      // エラーの先頭フレームは設定の検証元，ログの source は記録した起動処理を指す．
      expect(parseRecords(result.stderr)).toEqual([
        expect.objectContaining({
          event: 'server.startup_failed',
          source: expect.objectContaining({
            file: expect.stringMatching(/(?:^|\/)src\/runtime\/runApplication\.ts$/) as unknown,
          }) as unknown,
          error: expect.objectContaining({
            name: 'CONFIG_MISSING_API_KEY',
            code: 1001,
            stack: expect.stringMatching(
              /^[^\n]*\n\s+at [^\n]*\bsrc\/config\.ts:\d+:\d+\)?(?:\n|$)/,
            ) as unknown,
          }) as unknown,
        }),
        expect.objectContaining({ event: 'server.stopping', exitCode: 1 }),
      ])
    },
    20_000,
  )
})

describe('MCP diagnostic context', () => {
  // 並行要求：API 処理を重ねても，debug のログが同じ Tool 呼び出しの ID だけを引き継ぐ．
  it(
    caseTitle(cases.concurrentContext),
    async () => {
      const youtubeServer = await createConcurrentYoutubeHttpServer()
      const client = new Client({ name: 'youtube-mcp-context-test', version: '1.0.0' })
      const transport = new StdioClientTransport({
        command: process.execPath,
        args: ['--enable-source-maps', fixturePath, youtubeServer.rootUrl],
        env: { YOUTUBE_API_KEY: YTF.API_KEY.DUMMY, LOG_LEVEL: 'debug' },
        stderr: 'pipe',
      })
      let stderr = ''
      try {
        const serverStderr = transport.stderr
        if (!(serverStderr instanceof Readable)) {
          throw new Error('Expected the server stderr to be a readable stream.')
        }
        // 日本語などの文字がチャンク境界で分割されても，完全な文字として受け取る．
        serverStderr.setEncoding('utf8').on('data', (chunk: string) => {
          stderr += chunk
        })
        await client.connect(transport, { timeout: 15_000 })
        const results = await Promise.all(
          [1, 2].map(() =>
            client.callTool(
              {
                name: 'get-video-info',
                arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] },
              },
              requestOptions,
            ),
          ),
        )
        expect(results.every((result) => result.isError === false)).toBe(true)
        expect(youtubeServer.requests).toHaveLength(2)
        await expect.poll(() => parseRecords(stderr)).toHaveLength(9)
        const records = parseRecords(stderr).filter((record) => record.logContextId != null)
        // ID ごとに分ける前の順序で，どちらかが完了する前に両方が開始したことを確認する．
        const apiRecords = records.filter(
          (record) =>
            record.event === 'youtube.request.started' ||
            record.event === 'youtube.request.completed',
        )
        expect(apiRecords.map((record) => record.event)).toEqual([
          'youtube.request.started',
          'youtube.request.started',
          'youtube.request.completed',
          'youtube.request.completed',
        ])
        const ids = new Set(records.map((record) => record.logContextId))
        expect(ids.size).toBe(2)
        for (const id of ids) {
          const operation = records.filter((record) => record.logContextId === id)
          expect(operation.map((record) => record.event)).toEqual([
            'tool.started',
            'youtube.request.started',
            'youtube.request.completed',
            'tool.completed',
          ])
          expect(operation.every((record) => record.toolName === 'get-video-info')).toBe(true)
        }
      } finally {
        try {
          await client.close()
        } finally {
          try {
            await transport.close()
          } finally {
            await youtubeServer.close()
          }
        }
      }
    },
    20_000,
  )
})
