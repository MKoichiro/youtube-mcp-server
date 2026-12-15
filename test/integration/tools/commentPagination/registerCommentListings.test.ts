import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerListCommentReplies } from '#src/tools/listCommentReplies/registerListCommentReplies'
import { listCommentRepliesOutputSchema } from '#src/tools/listCommentReplies/schema/structuredContentSchema'
import { registerListCommentThreads } from '#src/tools/listCommentThreads/registerListCommentThreads'
import { listCommentThreadsOutputSchema } from '#src/tools/listCommentThreads/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { caseTitle } from '#test/cases/helpers'
import { registerCommentListingsSuite } from '#test/cases/integration/tools/commentPagination/registerCommentListings'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerCommentListingsSuite.cases
const threads = 'list-comment-threads'
const replies = 'list-comment-replies'
const videoId = YTF.VIDEO_ID.DEFAULT
const parentCommentId = 'parent-5'
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const runTool = vi.fn<RunTool>()
const sendToGoogle = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = sendToGoogle
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn(() => Promise.resolve(success(undefined)))
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  vi.resetAllMocks()
  getActiveChannelClient.mockResolvedValue(
    failure(EN.AUTH_CONNECTION_REQUIRED, {
      params: { loginCommand: 'auth login --client-file <path>' },
    }),
  )
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'comment-registration-test', version: '1.0.0' })
  registerListCommentThreads(server, getActiveChannelClient, runTool)
  registerListCommentReplies(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('comment listing registration', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(2)
    const pageSize = { type: 'integer', minimum: 1, maximum: 100 }
    const threadTool = tools.find((tool) => tool.name === threads)
    expect(threadTool).toMatchObject({
      title: 'List YouTube parent comments',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          video: { type: 'string' },
          channel: { type: 'string' },
          pageSize,
          order: { enum: ['time', 'relevance'] },
          cursor: { type: 'string' },
        },
        oneOf: [{ required: ['video'] }, { required: ['channel'] }, { required: ['cursor'] }],
        allOf: [
          { if: { required: ['cursor'] }, then: { maxProperties: 1 } },
          { if: { required: ['channel'] }, then: { properties: { order: { const: 'time' } } } },
        ],
      },
      outputSchema: {
        required: ['threads', 'nextCursor'],
        properties: {
          threads: {
            type: 'array',
            items: {
              properties: { threadId: { type: 'string' }, parentCommentId: { type: 'string' } },
            },
          },
        },
      },
    })
    expect(threadTool).toHaveProperty(
      'outputSchema.properties.threads.items.required',
      expect.arrayContaining(['threadId', 'parentCommentId', 'videoId']),
    )
    expect(tools.find((tool) => tool.name === replies)).toMatchObject({
      title: 'List YouTube comment replies',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: { parentCommentId: { type: 'string' }, pageSize, cursor: { type: 'string' } },
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['parentCommentId'] },
      },
      outputSchema: {
        required: ['parentCommentId', 'replies', 'nextCursor'],
        properties: {
          replies: { type: 'array', items: { properties: { commentId: { type: 'string' } } } },
        },
      },
    })
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidThreads), async () => {
    for (const input of [
      {},
      { video: videoId, channel: '@example' },
      { channel: '@example', order: 'relevance' },
      { cursor: 'next', video: videoId },
      { cursor: 'next', pageSize: 1 },
    ]) {
      expectMcpErrorContaining(
        await client.callTool({ name: threads, arguments: input }),
        'Input validation error:',
      )
    }
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidReplies), async () => {
    for (const input of [
      {},
      { pageSize: 1 },
      { cursor: 'next', parentCommentId },
      { cursor: 'next', pageSize: 1 },
    ]) {
      expectMcpErrorContaining(
        await client.callTool({ name: replies, arguments: input }),
        'Input validation error:',
      )
    }
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorization), async () => {
    for (const request of [
      { name: threads, arguments: { video: videoId } },
      { name: replies, arguments: { parentCommentId } },
    ]) {
      const result = await client.callTool(request)
      expectMcpErrorContaining(
        result,
        'Run youtube-mcp-server auth login --client-file <path>. [3201]',
      )
      const call = runTool.mock.lastCall
      assert(call)
      expect(call[0]).toBe(request.name)
      expect(call[1]).toBeInstanceOf(AbortSignal)
      expect(getActiveChannelClient).toHaveBeenLastCalledWith('readComments', call[1])
    }
    expect(runTool).toHaveBeenCalledTimes(2)
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pagination), async () => {
    getActiveChannelClient.mockResolvedValue(
      success({ channelId: 'viewer', youtubeClient, confirmStillActive }),
    )
    const parent = {
      id: 'thread-9',
      snippet: {
        videoId,
        totalReplyCount: 2,
        topLevelComment: { id: parentCommentId, snippet: { textDisplay: 'A question' } },
      },
    }
    const held = { snippet: { moderationStatus: 'heldForReview', textDisplay: 'Held reply' } }
    const reply = { id: 'reply-1', snippet: { parentId: parentCommentId, textDisplay: 'Answer' } }
    sendToGoogle
      .mockResolvedValueOnce(Response.json({ items: [parent], nextPageToken: 'threads-next' }))
      .mockResolvedValueOnce(Response.json({ items: [held], nextPageToken: 'replies-next' }))
      .mockResolvedValueOnce(Response.json({ items: [] }))
      .mockResolvedValueOnce(Response.json({ items: [reply] }))

    const firstThreads = await client.callTool({
      name: threads,
      arguments: { video: videoId, order: 'relevance', pageSize: 2 },
    })
    const threadPage = listCommentThreadsOutputSchema.parse(firstThreads.structuredContent)
    const [firstParent] = threadPage.threads
    assert(firstParent && threadPage.nextCursor)
    expect(firstParent).toMatchObject({
      threadId: 'thread-9',
      parentCommentId,
      text: 'A question',
      videoId,
    })
    const firstReplies = await client.callTool({
      name: replies,
      arguments: { parentCommentId: firstParent.parentCommentId, pageSize: 3 },
    })
    const replyPage = listCommentRepliesOutputSchema.parse(firstReplies.structuredContent)
    assert(replyPage.nextCursor)
    expect(replyPage).toMatchObject({ parentCommentId, replies: [] })
    expect(replyPage.nextCursor).not.toBe(threadPage.nextCursor)

    const lastThreads = await client.callTool({
      name: threads,
      arguments: { cursor: threadPage.nextCursor },
    })
    expect(lastThreads.structuredContent).toStrictEqual({ threads: [], nextCursor: null })
    const lastReplies = await client.callTool({
      name: replies,
      arguments: { cursor: replyPage.nextCursor },
    })
    expect(lastReplies.structuredContent).toMatchObject({
      parentCommentId,
      replies: [{ commentId: 'reply-1', text: 'Answer' }],
      nextCursor: null,
    })
    for (const result of [firstThreads, firstReplies, lastThreads, lastReplies]) {
      expect(result.isError).toBe(false)
      expect(result.content).toStrictEqual([
        { type: 'text', text: JSON.stringify(result.structuredContent) },
      ])
    }
    expect(confirmStillActive).toHaveBeenCalledTimes(4)
    const requests = sendToGoogle.mock.calls.map(([input]) => {
      const url = new URL(input instanceof Request ? input.url : input)
      return [
        url.pathname,
        url.searchParams.get('videoId'),
        url.searchParams.get('parentId'),
        url.searchParams.get('maxResults'),
        url.searchParams.get('pageToken'),
      ]
    })
    expect(requests).toStrictEqual([
      ['/youtube/v3/commentThreads', videoId, null, '2', null],
      ['/youtube/v3/comments', null, parentCommentId, '3', null],
      ['/youtube/v3/commentThreads', videoId, null, '2', 'threads-next'],
      ['/youtube/v3/comments', null, parentCommentId, '3', 'replies-next'],
    ])
  })
})
