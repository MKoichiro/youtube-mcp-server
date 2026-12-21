import type { Readable } from 'node:stream'

import type { StreamMethodOptions, youtube_v3 } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/server/validators/ajv'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import { createMcpServer } from '#src/server/createMcpServer'
import {
  createMcpServerLifecycle,
  type McpServerLifecycle,
  type ReportError,
} from '#src/server/lifecycle'
import { SERVER_INFO } from '#src/serverInfo'
import type { ToolDependencies } from '#src/tools/createToolDependencies'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import {
  fetchVideoSubtitles,
  type VideoSubtitleResult,
} from '#src/tools/getVideoTranscript/fetchVideoSubtitles'
import { encodePlaylistCursor } from '#src/tools/playlistPagination/playlistCursorCodec'
import type { VideoAnalyzer } from '#src/videoAnalysis'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { createMcpServerSuite } from '#test/cases/integration/server/createMcpServer'
import { publishedNames, publishedToolAnnotations } from '#test/fixtures/publishedTools'
import { YTF } from '#test/fixtures/youtube'
import { expectChannelTools } from '#test/helpers/expectChannelTools'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const cases = createMcpServerSuite.cases

// Exercise tool and SDK cancellation and use the completion log to confirm cleanup.
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

// Stub external transcript retrieval and exercise conversion, storage, paging and shutdown.
vi.mock('#src/tools/getVideoTranscript/fetchVideoSubtitles', () => ({
  fetchVideoSubtitles: vi.fn(),
}))

type StreamList = (
  params: youtube_v3.Params$Resource$Videos$List,
  options: StreamMethodOptions,
) => Promise<{ status: number; data: Readable | string }>

const reportError = vi.fn<ReportError>()
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const clients: Client[] = []
const pendingCalls: Promise<unknown>[] = []
const releaseRequests: (() => void)[] = []
const outputFields = [
  'videoId',
  'title',
  'channelId',
  'channelTitle',
  'publishedAt',
  'durationSeconds',
  'thumbnails',
  'normalizedVideoUrl',
  'statistics',
  'hasManualCaptions',
  'defaultLanguage',
  'defaultAudioLanguage',
  'liveStatus',
  'liveStreamingDetails',
  'retrievedAt',
]

let youtubeClient: youtube_v3.Youtube
let videos: { list: StreamList }
let dependencies: ToolDependencies
let lifecycle: McpServerLifecycle

/**
 * Connect an in-memory MCP client to the server built with the test's dependencies.
 *
 * @returns The connected server and client.
 * @throws Rejects if either end cannot connect.
 */
const connectServer = async () => {
  const server = createMcpServer(dependencies, lifecycle, reportError)
  const client = new Client({ name: 'server-factory-test', version: '1.0.0' })
  clients.push(client)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
  return { server, client }
}

beforeEach(() => {
  vi.resetAllMocks()
  youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
  // Control the SDK client's stream call to prevent external API traffic.
  videos = youtubeClient.videos
  vi.spyOn(videos, 'list').mockImplementation(() => {
    throw new Error('Unexpected SDK request')
  })
  lifecycle = createMcpServerLifecycle(reportError)
  dependencies = {
    youtubeClient,
    videoAnalysis: null,
    store: createTranscriptStore(),
    trackCleanup: (cleanup) => lifecycle.trackCleanup(cleanup),
    readConnectedChannels: vi.fn(),
    getActiveChannelClient,
  }
})

afterEach(async () => {
  try {
    const closing = lifecycle.close()
    // Release pending SDK requests and MCP connections even after an assertion failure.
    for (const release of releaseRequests) {
      release()
    }
    await Promise.all([closing, ...clients.map((client) => client.close())])
    await Promise.allSettled(pendingCalls)
  } finally {
    clients.length = 0
    pendingCalls.length = 0
    releaseRequests.length = 0
    vi.restoreAllMocks()
  }
})

describe('createMcpServer', () => {
  // Check the factory's public contract using a connected client.
  it(caseTitle(cases.publishedTools), async () => {
    const analyze = vi.fn<VideoAnalyzer['analyze']>()
    dependencies = {
      ...dependencies,
      videoAnalysis: { analyzer: { analyze }, model: 'gemini-test-model' },
    }
    const { client } = await connectServer()
    const { tools } = await client.listTools()

    expect(client.getServerVersion()).toEqual({
      name: SERVER_INFO.NAME,
      version: SERVER_INFO.VERSION,
    })
    expect(tools.map((tool) => tool.name)).toEqual(Object.keys(publishedToolAnnotations))
    expect(Object.fromEntries(tools.map(({ name, annotations }) => [name, annotations]))).toEqual(
      publishedToolAnnotations,
    )
    expect(dependencies.readConnectedChannels).not.toHaveBeenCalled()
    const info = tools.find((tool) => tool.name === 'get-video-info')
    const transcript = tools.find((tool) => tool.name === 'get-video-transcript')
    expect(info).toMatchObject({
      name: 'get-video-info',
      title: 'Get YouTube video information',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        required: ['videos'],
        properties: { videos: { type: 'array' } },
      },
      // For the older protocol the SDK wraps array output schemas in an object with a result property.
      outputSchema: {
        type: 'object',
        required: ['result'],
        properties: {
          result: {
            type: 'array',
            items: {
              anyOf: [
                { properties: { result: { required: outputFields } } },
                { required: ['input', 'result', 'error'] },
              ],
            },
          },
        },
      },
    })
    expect(Object.keys(info?.inputSchema.properties ?? {})).toEqual(['videos', 'globalOptions'])
    expect(transcript).toMatchObject({
      title: 'Get YouTube video transcript',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        minProperties: 1,
        maxProperties: 1,
        properties: { video: { type: 'string' }, cursor: { type: 'string' } },
      },
      outputSchema: {
        type: 'object',
        required: ['videoId', 'language', 'subtitleType', 'segments', 'nextCursor'],
      },
    })
    expectChannelTools(tools)
    expect(tools.find((tool) => tool.name === 'search-youtube')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        properties: { q: { type: 'string' }, types: { type: 'array' }, cursor: { type: 'string' } },
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
      },
      outputSchema: { type: 'object', required: ['items', 'regionCode', 'pageInfo', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-my-playlists')).toMatchObject({
      title: 'List my YouTube playlists',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        maxProperties: 1,
        properties: { pageSize: { type: 'integer' }, cursor: { type: 'string' } },
      },
      outputSchema: { type: 'object', required: ['playlists', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-playlist-items')).toMatchObject({
      title: 'List YouTube playlist items',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['playlist'], not: { required: ['pageSize', 'match'] } },
        properties: {
          playlist: { type: 'string' },
          match: { type: 'array', minItems: 1, maxItems: 10 },
          pageSize: { type: 'integer' },
          cursor: { type: 'string' },
        },
      },
      outputSchema: {
        type: 'object',
        anyOf: [
          { required: ['playlistId', 'items', 'nextCursor'] },
          { required: ['playlistId', 'items', 'nextCursor', 'inputErrors'] },
        ],
      },
    })
    expect(tools.find((tool) => tool.name === 'list-my-liked-videos')).toMatchObject({
      title: 'List my liked YouTube videos',
      annotations: { readOnlyHint: true },
      inputSchema: { maxProperties: 1, properties: { pageSize: {}, cursor: {} } },
      outputSchema: { required: ['playlistId', 'items', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'create-playlist')).toMatchObject({
      title: 'Create a YouTube playlist',
      annotations: { readOnlyHint: false, idempotentHint: false },
      inputSchema: { required: ['title'] },
      outputSchema: {
        type: 'object',
        oneOf: [
          { properties: { status: { const: 'created' } } },
          { properties: { status: { enum: ['notExecuted', 'failed', 'unconfirmed'] } } },
        ],
      },
    })
    expect(tools.find((tool) => tool.name === 'add-videos-to-playlist')).toMatchObject({
      title: 'Add videos to a YouTube playlist',
      annotations: { readOnlyHint: false, idempotentHint: false },
      inputSchema: { required: ['playlist', 'videos'] },
      outputSchema: { required: ['playlistId', 'playlistUrl', 'items', 'stopReason'] },
    })
    expect(tools.find((tool) => tool.name === 'list-channel-playlists')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        additionalProperties: false,
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['channel'] },
        properties: {
          channel: { type: 'string' },
          pageSize: { type: 'integer' },
          cursor: { type: 'string' },
        },
      },
      outputSchema: { required: ['channelId', 'playlists', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-comment-threads')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        oneOf: [{ required: ['video'] }, { required: ['channel'] }, { required: ['cursor'] }],
      },
      outputSchema: { required: ['threads', 'nextCursor'] },
    })
    expect(tools.find((tool) => tool.name === 'list-comment-replies')).toMatchObject({
      annotations: { readOnlyHint: true },
      inputSchema: {
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['parentCommentId'] },
      },
      outputSchema: { required: ['parentCommentId', 'replies', 'nextCursor'] },
    })
    const destructive = { readOnlyHint: false, destructiveHint: true }
    expect(tools.find((tool) => tool.name === 'move-playlist-item')).toMatchObject({
      annotations: destructive,
      inputSchema: { required: ['playlist', 'playlistItemId', 'playlistPosition'] },
      outputSchema: {
        oneOf: ['moved', 'notExecuted', 'failed', 'unconfirmed'].map((status) => ({
          properties: { status: { const: status } },
        })),
      },
    })
    expect(tools.find((tool) => tool.name === 'remove-videos-from-playlist')).toMatchObject({
      annotations: destructive,
      inputSchema: {
        required: ['playlist', 'playlistItemIds'],
        properties: { playlistItemIds: { type: 'array', minItems: 1 } },
      },
      outputSchema: {
        required: ['playlistId', 'items', 'stopReason'],
        properties: {
          items: {
            items: {
              oneOf: [
                {
                  required: ['playlistItemId', 'status', 'error'],
                  properties: {
                    status: { enum: ['removed', 'notFound', 'notExecuted'] },
                    error: { type: 'null' },
                  },
                },
                {
                  required: ['playlistItemId', 'status', 'error'],
                  properties: {
                    status: { enum: ['failed', 'unconfirmed'] },
                    error: { required: ['code', 'message'] },
                  },
                },
              ],
            },
          },
        },
      },
    })
    for (const [name, status, inputSchema] of [
      [
        'update-playlist',
        'updated',
        {
          required: ['playlist'],
          anyOf: ['title', 'description', 'privacyStatus', 'originalLanguage'].map((field) => ({
            required: [field],
          })),
          properties: { originalLanguage: { type: 'string' }, targetLanguage: { type: 'string' } },
        },
      ],
      ['delete-playlist', 'deleted', { required: ['playlist'], additionalProperties: false }],
    ] as const) {
      expect(tools.find((tool) => tool.name === name)).toMatchObject({
        annotations: destructive,
        inputSchema,
        outputSchema: {
          oneOf: [
            {
              required: ['playlistId', 'status', 'error'],
              properties: { status: { const: status }, error: { type: 'null' } },
            },
            {
              properties: {
                status: { enum: ['notExecuted', 'failed'] },
                error: { required: ['code', 'message'] },
              },
            },
            {
              properties: {
                status: { const: 'unconfirmed' },
                error: { properties: { code: { const: 3304 } } },
              },
            },
          ],
        },
      })
    }
    expect(tools.find((tool) => tool.name === 'analyze-video')).toMatchObject({
      title: 'Analyze YouTube video with Gemini',
      annotations: { readOnlyHint: true },
      inputSchema: { type: 'object', required: ['video', 'question'] },
      outputSchema: {
        type: 'object',
        required: [
          'videoId',
          'answer',
          'evidence',
          'analyzedRange',
          'videoDurationSeconds',
          'settings',
        ],
      },
    })
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(fetchVideoSubtitles).not.toHaveBeenCalled()
    expect(JSON.stringify(tools)).not.toContain(YTF.API_KEY.DUMMY)
    expect(videos.list).not.toHaveBeenCalled()
    expect(analyze).not.toHaveBeenCalled()
    expect(reportError).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.publishedInput, {
      search: {
        name: 'search-youtube',
        accepted: { types: ['playlist'], videoCaption: 'closedCaption' },
        rejected: { types: 'playlist' },
        code: 2014,
      },
      searchContinuation: {
        name: 'search-youtube',
        accepted: { cursor: 'invalid' },
        rejected: { cursor: 'invalid', q: 'Kyoto' },
        code: 2015,
      },
      regular: {
        name: 'list-playlist-items',
        accepted: { playlist: 'invalid playlist', pageSize: 1 },
        rejected: { playlist: 'invalid playlist', pageSize: 0 },
        code: 2007,
      },
      match: {
        name: 'list-playlist-items',
        accepted: { playlist: 'invalid playlist', match: [YTF.VIDEO_ID.DEFAULT] },
        rejected: { playlist: 'invalid playlist', match: [YTF.VIDEO_ID.DEFAULT], pageSize: 1 },
        code: 2007,
      },
      channel: {
        name: 'list-channel-playlists',
        accepted: { channel: 'display name', pageSize: 1 },
        rejected: { channel: 'display name', cursor: 'invalid' },
        code: 2009,
      },
      continuation: {
        name: 'list-channel-playlists',
        accepted: { cursor: 'invalid' },
        rejected: { cursor: 'invalid', pageSize: 1 },
        code: 2008,
      },
      threads: {
        name: 'list-comment-threads',
        accepted: { channel: 'display name', order: 'time' },
        rejected: { channel: 'display name', order: 'relevance' },
        code: 2009,
      },
      replies: {
        name: 'list-comment-replies',
        accepted: { cursor: 'invalid' },
        rejected: { cursor: 'invalid', parentCommentId: 'parent-A' },
        code: 2010,
      },
      move: {
        name: 'move-playlist-item',
        accepted: { playlist: 'invalid playlist', playlistItemId: 'item-A', playlistPosition: 1 },
        rejected: { playlist: 'invalid playlist', playlistItemId: 'item-A', playlistPosition: 0 },
        code: 2007,
      },
      remove: {
        name: 'remove-videos-from-playlist',
        accepted: { playlist: 'invalid playlist', playlistItemIds: ['item-A'] },
        rejected: { playlist: 'invalid playlist', playlistItemIds: [] },
        code: 2007,
      },
      update: {
        name: 'update-playlist',
        accepted: { playlist: 'invalid playlist', description: '' },
        rejected: { playlist: 'invalid playlist' },
        code: 2007,
      },
      updateLanguage: {
        name: 'update-playlist',
        accepted: { playlist: 'invalid playlist', originalLanguage: 'ja' },
        rejected: { playlist: 'invalid playlist', targetLanguage: 'ja' },
        code: 2007,
      },
      delete: {
        name: 'delete-playlist',
        accepted: { playlist: 'invalid playlist' },
        rejected: { playlist: 'invalid playlist', playlistItemIds: ['item-A'] },
        code: 2007,
      },
      analysis: {
        name: 'analyze-video',
        accepted: { video: 'invalid video', question: 'What is shown?' },
        rejected: { video: 'invalid video', question: ' ' },
        code: 3401,
      },
    }),
  )('$name', async ({ data: { name, accepted, rejected, code } }) => {
    const { client } = await connectServer()
    const { tools } = await client.listTools()
    const tool = tools.find((entry) => entry.name === name)
    assert(tool)
    const publishedSchema: Record<string, unknown> = tool.inputSchema
    const validateInput = new AjvJsonSchemaValidator().getValidator(publishedSchema)
    expect(validateInput(accepted).valid).toBe(true)
    expect(validateInput(rejected).valid).toBe(false)

    // Invalid references let accepted input reach the handler without making any external call.
    expectMcpErrorContaining(await client.callTool({ name, arguments: accepted }), `[${code}]`)
    expectMcpErrorContaining(
      await client.callTool({ name, arguments: rejected }),
      'Input validation error:',
    )
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.commentInputs), async () => {
    const { client } = await connectServer()
    const { tools } = await client.listTools()
    const video = YTF.VIDEO_ID.DEFAULT
    const expectedActiveChannelId = 'UC0123456789012345678901'
    const post = { video, expectedActiveChannelId, text: 'A question' }
    const target = {
      video,
      expectedActiveChannelId,
      threadId: 'thread-A',
      commentType: 'reply',
      commentId: 'reply-A',
    }
    const requests = [
      { name: 'list-connected-channels', valid: {}, invalid: { channel: expectedActiveChannelId } },
      { name: 'post-comment', valid: post, invalid: { video, text: post.text } },
      {
        name: 'reply-to-comment',
        valid: { ...post, threadId: target.threadId, parentCommentId: 'parent-A' },
        invalid: { ...post, threadId: target.threadId, commentId: 'parent-A' },
      },
      {
        name: 'update-comment',
        valid: { ...target, text: 'New text' },
        invalid: { ...target, text: ' ' },
      },
      { name: 'delete-comment', valid: target, invalid: { ...target, text: 'Extra field' } },
    ]
    const validator = new AjvJsonSchemaValidator()
    for (const { name, valid, invalid } of requests) {
      const tool = tools.find((entry) => entry.name === name)
      assert(tool?.outputSchema)
      const schema: Record<string, unknown> = tool.inputSchema
      const validateInput = validator.getValidator(schema)
      expect(validateInput(valid).valid).toBe(true)
      expect(validateInput(invalid).valid).toBe(false)
      expectMcpErrorContaining(
        await client.callTool({ name, arguments: invalid }),
        'Input validation error:',
      )
    }
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(dependencies.readConnectedChannels).not.toHaveBeenCalled()

    vi.mocked(dependencies.readConnectedChannels).mockResolvedValue(
      success({ channelIds: [], activeChannelId: null }),
    )
    getActiveChannelClient.mockResolvedValue(failure(EN.AUTH_EXPECTED_CHANNEL_MISMATCH))
    for (const { name, valid } of requests) {
      const result = await client.callTool({ name, arguments: valid })
      const tool = tools.find((entry) => entry.name === name)
      assert(tool?.outputSchema)
      const schema: Record<string, unknown> = tool.outputSchema
      expect(validator.getValidator(schema)(result.structuredContent).valid).toBe(true)
      expect(result.content).toStrictEqual([
        { type: 'text', text: JSON.stringify(result.structuredContent) },
      ])
      if (name === 'list-connected-channels') {
        expect(result.isError).toBe(false)
        expect(result.structuredContent).toStrictEqual({ activeChannelId: null, channels: [] })
      } else {
        expect(result.isError).toBe(true)
        expect(result.structuredContent).toMatchObject({
          status: 'notExecuted',
          requestedTarget: { expectedActiveChannelId, videoId: video },
          error: { code: 3237 },
        })
        expect(getActiveChannelClient).toHaveBeenLastCalledWith(
          'write',
          expect.any(AbortSignal),
          expectedActiveChannelId,
        )
      }
    }
    expect(dependencies.readConnectedChannels).toHaveBeenCalledOnce()
    expect(getActiveChannelClient).toHaveBeenCalledTimes(4)
  })

  it(caseTitle(cases.sharedTranscript), async () => {
    const trackCleanup = vi.spyOn(lifecycle, 'trackCleanup')
    const closed = { list: { status: 'closed' }, download: { status: 'closed' } } as const
    let releaseCleanup!: () => void
    const cleanup = new Promise<typeof closed>((resolve) => {
      releaseCleanup = () => resolve(closed)
    })
    releaseRequests.push(releaseCleanup)
    const videoId = YTF.VIDEO_ID.DEFAULT
    const metadata = { videoId, language: 'en', subtitleType: 'manual' } as const
    const firstText = 'a'.repeat(30_000)
    const secondText = 'b'.repeat(30_000)
    vi.mocked(fetchVideoSubtitles).mockReturnValue({
      cleanup,
      result: Promise.resolve(
        success<VideoSubtitleResult>({
          ...metadata,
          status: 'retrieved',
          webVtt: [
            'WEBVTT',
            '',
            '00:00:00.000 --> 00:00:01.000',
            firstText,
            '',
            '00:00:01.000 --> 00:00:02.000',
            secondText,
          ].join('\n'),
        }),
      ),
    })

    const first = await connectServer()
    const firstPage = await first.client.callTool({
      name: 'get-video-transcript',
      arguments: { video: videoId },
    })
    expect(firstPage.isError).toBe(false)
    const content = firstPage.structuredContent
    assert(typeof content === 'object' && content !== null && 'nextCursor' in content)
    const cursor = content.nextCursor
    assert(typeof cursor === 'string')
    expect(firstPage.structuredContent).toEqual({
      ...metadata,
      segments: [{ startSeconds: 0, endSeconds: 1, text: firstText }],
      nextCursor: cursor,
    })
    await first.server.close()

    const second = await connectServer()
    expect(second.server).not.toBe(first.server)
    const secondPage = await second.client.callTool({
      name: 'get-video-transcript',
      arguments: { cursor },
    })
    expect(secondPage.isError).toBe(false)
    expect(secondPage.structuredContent).toEqual({
      ...metadata,
      segments: [{ startSeconds: 1, endSeconds: 2, text: secondText }],
      nextCursor: null,
    })
    expect(fetchVideoSubtitles).toHaveBeenCalledExactlyOnceWith(
      videoId,
      youtubeClient,
      expect.any(AbortSignal),
      expect.any(Function),
    )
    expect(trackCleanup).toHaveBeenCalledTimes(1)
    expect(trackCleanup.mock.calls[0]?.[0]).toBe(cleanup)

    // Both connections have closed. Only cleanup of the initial request remains.
    await second.server.close()
    const completed = vi.fn()
    const shutdown = lifecycle.close().then(completed)
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(completed).not.toHaveBeenCalled()
    releaseCleanup()
    await shutdown
    expect(completed).toHaveBeenCalledTimes(1)
    expect(reportError).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.playlistShutdown, {
      playlists: { name: 'list-my-playlists', arguments: {} },
      liked: { name: 'list-my-liked-videos', arguments: {} },
      threads: { name: 'list-comment-threads', arguments: { video: YTF.VIDEO_ID.DEFAULT } },
      post: {
        name: 'post-comment',
        arguments: {
          video: YTF.VIDEO_ID.DEFAULT,
          expectedActiveChannelId: 'UC0123456789012345678901',
          text: 'Question',
        },
      },
      replies: { name: 'list-comment-replies', arguments: { parentCommentId: 'parent-A' } },
      move: {
        name: 'move-playlist-item',
        arguments: { playlist: 'PL-owned', playlistItemId: 'item-A', playlistPosition: 1 },
      },
      create: { name: 'create-playlist', arguments: { title: 'Review' } },
      add: {
        name: 'add-videos-to-playlist',
        arguments: { playlist: 'PL-owned', videos: [YTF.VIDEO_ID.DEFAULT] },
      },
      remove: {
        name: 'remove-videos-from-playlist',
        arguments: { playlist: 'PL-owned', playlistItemIds: ['item-A'] },
      },
      update: { name: 'update-playlist', arguments: { playlist: 'PL-owned', title: 'Review' } },
      delete: { name: 'delete-playlist', arguments: { playlist: 'PL-owned' } },
      items: {
        name: 'list-playlist-items',
        arguments: {
          cursor: encodePlaylistCursor({
            version: 1,
            tool: 'list-playlist-items',
            channelId: 'channel-a',
            playlistId: 'PL-test',
            pageSize: 1,
            pageToken: 'next-page',
          }),
        },
      },
    }),
  )('$name', async ({ data: request }) => {
    const listItems = vi.spyOn(youtubeClient.playlistItems, 'list').mockImplementation(() => {
      throw new Error('Unexpected API-key playlist item request')
    })
    const { client } = await connectServer()
    let release!: () => void
    const released = new Promise<void>((resolve) => {
      release = resolve
    })
    releaseRequests.push(release)
    const started = new Promise<AbortSignal>((resolve) => {
      getActiveChannelClient.mockImplementationOnce(async (_operation, signal) => {
        resolve(signal)
        await released
        return failure(EN.AUTH_STORE_LOCKED)
      })
    })

    const pending = client.callTool(request)
    pendingCalls.push(pending)
    const rejected = expect(pending).rejects.toBeDefined()
    const signal = await started
    const completed = vi.fn()
    const closing = lifecycle.close().then(completed)
    await rejected
    await vi.waitFor(() => expect(signal.aborted).toBe(true))
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(completed).not.toHaveBeenCalled()
    release()
    await closing
    expect(completed).toHaveBeenCalledTimes(1)
    expect(listItems).not.toHaveBeenCalled()
    expect(reportError).not.toHaveBeenCalled()
  })

  // Reject new instances and their registration for shutdown as soon as close starts.
  it(caseTitle(cases.rejectsCreationDuringShutdown), async () => {
    const closing = lifecycle.close()

    expect(lifecycle.stopping).toBe(true)
    expect(() => createMcpServer(dependencies, lifecycle, reportError)).toThrow(
      'Cannot create an MCP server during shutdown.',
    )
    await closing
    expect(videos.list).not.toHaveBeenCalled()
    expect(reportError).not.toHaveBeenCalled()
  })

  // Distinguish closing one instance from aborting and awaiting tools during global shutdown.
  it(caseTitle(cases.isolatedShutdown), async () => {
    const first = await connectServer()
    const second = await connectServer()
    expect(first.server).not.toBe(second.server)

    let markStarted!: (signal: AbortSignal) => void
    let markAborted!: () => void
    let releaseRequest!: () => void
    const started = new Promise<AbortSignal>((resolve) => {
      markStarted = resolve
    })
    const aborted = new Promise<void>((resolve) => {
      markAborted = resolve
    })
    const released = new Promise<void>((resolve) => {
      releaseRequest = resolve
    })
    releaseRequests.push(releaseRequest)

    vi.mocked(videos.list).mockImplementation(async (_params, options) => {
      const signal = options.signal
      if (!signal) {
        throw new Error('Expected an SDK signal.')
      }
      signal.throwIfAborted()
      signal.addEventListener('abort', markAborted, { once: true })
      markStarted(signal)
      // Separate cancellation notification from SDK cleanup and verify that close waits for both.
      await released
      throw new DOMException('I/O was aborted', 'AbortError')
    })

    const pending = first.client.callTool({
      name: 'get-video-info',
      arguments: { videos: [{ video: YTF.VIDEO_ID.DEFAULT }] },
    })
    pendingCalls.push(pending)
    void pending.catch(() => {})
    const signal = await started

    await second.server.close()
    expect(signal.aborted).toBe(false)
    expect(lifecycle.stopping).toBe(false)
    expect((await first.client.listTools()).tools.map((tool) => tool.name).sort()).toEqual(
      publishedNames,
    )
    expect(logger.info).not.toHaveBeenCalled()

    let closed = false
    const closing = lifecycle.close().then(() => {
      closed = true
    })
    await aborted
    // Advance promise continuations and verify shutdown still waits for SDK cleanup to be released.
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(signal.aborted).toBe(true)
    expect(closed).toBe(false)
    expect(logger.info).not.toHaveBeenCalled()

    releaseRequest()
    await closing
    await expect(pending).rejects.toBeDefined()

    expect(videos.list).toHaveBeenCalledTimes(1)
    expect(logger.info).toHaveBeenCalledExactlyOnceWith('tool.completed', {
      outcome: 'cancelled',
      durationMs: expect.any(Number) as unknown,
    })
    expect(reportError).not.toHaveBeenCalled()
  })
})
