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
// Allow time to connect to and call a newly started child process. This is a test timeout.
const startupRequestOptions = { timeout: 15_000 }

/**
 * Read complete newline-delimited JSON records and leave a partial trailing line for the next read.
 *
 * @param output - Captured JSON log output with a possibly incomplete final line.
 * @returns Parsed records ending in a newline.
 * @throws SyntaxError if a complete line contains invalid JSON.
 */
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
      // Check that startup trims surrounding whitespace before registering and sending an API key.
      env: { YOUTUBE_API_KEY: ` \t${YTF.API_KEY.DUMMY}\n `, LOG_LEVEL: 'info' },
      stderr: 'pipe',
    })

    stderr = ''
    const serverStderr = transport.stderr
    if (!(serverStderr instanceof Readable)) {
      throw new Error('Expected the server stderr to be a readable stream.')
    }
    // Reassemble multibyte characters even when a chunk boundary splits a character.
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

  // Discover get-video-info and its input and output schemas over stdio.
  it(
    caseTitle(cases.publishedSchemas),
    async () => {
      // Check the server name, required string video input and object output schema.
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

  // Send a video URL through MCP and retrieve formatted information from the server process.
  it(
    caseTitle(cases.videoInformation),
    async () => {
      // List tools first so the client learns the output schema.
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

      // Expect isError to be false and the JSON text to match the structured video data.
      // With the default connection, the SDK wraps a structured array in a result property.
      expect(result.isError).toBe(false)
      expect(result.structuredContent).toEqual({ result: expected })
      const { result: items } = result.structuredContent as { result: unknown }
      expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(items) }])

      // At info level log the tool outcome and omit API progress and retrieved content.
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

  // Check that the separate server process returns multiple videos in input order with a single API request.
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

  // Check that per-input options and language reach the server process under both protocol versions.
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
        // List tools first so the client learns the output schema.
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
          await optionsClient.close()
        } finally {
          await optionsTransport.close()
        }
      }
    },
    30_000,
  )

  // Pass a numeric video value to exercise the registered schema's string requirement.
  it(
    caseTitle(cases.invalidInputType),
    async () => {
      const result = await client.callTool(
        { name: 'get-video-info', arguments: { videos: [{ video: 123 }] } },
        requestOptions,
      )

      // Expect one error text containing "Input validation error:" and no structuredContent.
      expectMcpErrorContaining(result, 'Input validation error:')
      expect(youtubeServer?.requests).toHaveLength(0)
    },
    10_000,
  )

  // Send a valid video ID after invalid input to exercise subsequent requests on the same connection.
  it(
    caseTitle(cases.continuesAfterInvalidVideo),
    async () => {
      const failed = await client.callTool(
        { name: 'get-video-info', arguments: { videos: [{ video: 'not-a-valid-video' }] } },
        requestOptions,
      )

      // Expect an item-level input error first, followed by successful retrieval of the requested video.
      expect(failed.isError).toBe(false)
      expect(failed.structuredContent).toMatchObject({
        result: [{ input: 'not-a-valid-video', result: null, error: { code: 2001 } }],
      })
      expect(youtubeServer?.requests).toHaveLength(0)

      // Reuse the same connection and server process.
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

  // Request a video that returns HTTP 403 and verify the client receives the retrieval failure.
  it(
    caseTitle(cases.httpFailure),
    async () => {
      const result = await client.callTool(
        { name: 'get-video-info', arguments: { videos: [{ video: YTF.VIDEO_ID.HTTP_403 }] } },
        requestOptions,
      )

      // Expect one text entry for permission error 3009 and no structuredContent.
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
  // Exercise stdio connection, tool discovery and shutdown with invalid HTTP configuration.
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
        'add-videos-to-playlist',
        'analyze-video',
        'create-playlist',
        'delete-playlist',
        'get-video-info',
        'get-video-transcript',
        'list-channel-playlists',
        'list-comment-replies',
        'list-comment-threads',
        'list-my-liked-videos',
        'list-my-playlists',
        'list-playlist-items',
        'move-playlist-item',
        'remove-videos-from-playlist',
        'search-youtube',
        'update-playlist',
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

  // Missing, empty and whitespace-only keys must exit with status 1 before calling the API.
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
        // Construct an environment that prevents the parent's API key from leaking into missing-key cases.
        env: {
          ...getDefaultEnvironment(),
          LOG_LEVEL: 'info',
          ...(apiKey === undefined ? {} : { YOUTUBE_API_KEY: apiKey }),
        },
        encoding: 'utf8',
        timeout: 15_000,
      })

      // Expect a successful spawn followed by exit code 1 and only the missing-key error on stderr.
      expect(result.error).toBeUndefined()
      expect(result.status).toBe(1)
      expect(result.stdout).toBe('')
      // The first stack frame identifies configuration validation. The log source identifies startup code.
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
  // Overlap API requests and verify that debug logs retain the ID of their own tool call.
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
        // Reassemble multibyte characters even when a chunk boundary splits a character.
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
        // Check the original event order before grouping by ID to verify both calls started before either completed.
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
