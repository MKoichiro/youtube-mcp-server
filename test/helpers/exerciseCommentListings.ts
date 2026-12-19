import { readFile, writeFile } from 'node:fs/promises'

import type { Client } from '@modelcontextprotocol/client'
import { assert, expect } from 'vitest'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { listCommentRepliesOutputSchema } from '#src/tools/listCommentReplies/schema/structuredContentSchema'
import { listCommentThreadsOutputSchema } from '#src/tools/listCommentThreads/schema/structuredContentSchema'
import { publishedNames } from '#test/fixtures/publishedTools'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining, type McpToolResultLike } from '#test/helpers/mcpAssertions'

const ready = {
  version: 1,
  status: 'ready',
  activeChannelId: 'channel-a',
  clientConfig: { clientId: 'fixture-id', clientSecret: 'fixture-secret' },
  channels: [
    { channelId: 'channel-a', displayName: 'A', refreshToken: 'fixture-write-refresh' },
    { channelId: 'channel-b', displayName: 'B', refreshToken: 'fixture-refresh' },
  ],
} satisfies AuthStoreState

/**
 * Compare the two representations received over MCP.
 *
 * @param result - Successful comment listing from the built server.
 * @returns No value.
 */
const expectPageContent = (result: McpToolResultLike): void => {
  expect(result.isError).toBe(false)
  expect(result.content).toStrictEqual([
    { type: 'text', text: JSON.stringify(result.structuredContent) },
  ])
}

/**
 * Read interleaved parent and reply pages over the connected MCP transport. Change the selected
 * viewer while a Google response is in flight to ensure neither tool exposes the previous viewer's page.
 *
 * @param client - MCP client connected to a fresh built server.
 * @param recordPath - Synthetic selection file, initially absent, read by the server.
 * @param requestsPath - Ordered history of requests at the Google SDK fetch boundary.
 * @returns After checking both tools' public results and their upstream requests.
 */
export const exerciseCommentListings = async (
  client: Client,
  recordPath: string,
  requestsPath: string,
): Promise<void> => {
  const tools = await client.listTools()
  expect(tools.tools).toHaveLength(publishedNames.length)
  const threads = 'list-comment-threads'
  const replies = 'list-comment-replies'
  const firstThreads = {
    name: threads,
    arguments: { video: YTF.VIDEO_ID.DEFAULT, pageSize: 2, order: 'relevance' },
  }
  for (const request of [
    firstThreads,
    { name: replies, arguments: { parentCommentId: 'parent-question' } },
  ]) {
    expectMcpErrorContaining(
      await client.callTool(request),
      'Run youtube-mcp-server auth login --client-file <path>. [3201]',
    )
  }

  await writeFile(recordPath, JSON.stringify(ready), { flag: 'wx' })
  const parents = await client.callTool(firstThreads)
  expectPageContent(parents)
  const first = listCommentThreadsOutputSchema.parse(parents.structuredContent)
  expect(first.threads).toMatchObject([
    {
      threadId: 'thread-distinct-from-parent',
      parentCommentId: 'parent-question',
      videoId: YTF.VIDEO_ID.DEFAULT,
      totalReplyCount: 2,
      text: 'A question',
      likeCount: 7,
      viewerRating: 'like',
    },
  ])
  const [parent] = first.threads
  assert(parent && first.nextCursor)
  const parentCommentId = parent.parentCommentId
  const firstReplies = { name: replies, arguments: { parentCommentId, pageSize: 1 } }
  const answers = await client.callTool(firstReplies)
  expectPageContent(answers)
  const second = listCommentRepliesOutputSchema.parse(answers.structuredContent)
  expect(second).toMatchObject({
    parentCommentId,
    replies: [
      { commentId: 'reply-first', text: 'First answer', likeCount: 1, viewerRating: 'none' },
    ],
  })
  assert(second.nextCursor)
  expect(second.nextCursor).not.toBe(first.nextCursor)
  // A cursor for the other tool must be rejected without issuing a Google request.
  for (const request of [
    { name: threads, arguments: { cursor: second.nextCursor } },
    { name: replies, arguments: { cursor: first.nextCursor } },
  ]) {
    expectMcpErrorContaining(
      await client.callTool(request),
      'restart this tool with its first-page arguments. [2010]',
    )
  }

  const lastParents = await client.callTool({
    name: threads,
    arguments: { cursor: first.nextCursor },
  })
  expectPageContent(lastParents)
  expect(lastParents.structuredContent).toStrictEqual({ threads: [], nextCursor: null })
  const held = await client.callTool({ name: replies, arguments: { cursor: second.nextCursor } })
  expectPageContent(held)
  const middle = listCommentRepliesOutputSchema.parse(held.structuredContent)
  assert(middle.nextCursor)
  expect(middle).toStrictEqual({ parentCommentId, replies: [], nextCursor: middle.nextCursor })
  const lastReplies = await client.callTool({
    name: replies,
    arguments: { cursor: middle.nextCursor },
  })
  expectPageContent(lastReplies)
  expect(lastReplies.structuredContent).toMatchObject({
    parentCommentId,
    replies: [{ commentId: 'reply-last', text: 'Last answer', likeCount: 1, viewerRating: 'none' }],
    nextCursor: null,
  })

  const disabled = await client.callTool({
    name: threads,
    arguments: { video: YTF.VIDEO_ID.HTTP_403 },
  })
  expectMcpErrorContaining(disabled, 'Comments are disabled for the requested target. [3013]')

  for (const request of [firstThreads, firstReplies]) {
    await writeFile(
      recordPath + '.next',
      JSON.stringify({ ...ready, activeChannelId: 'channel-b' }),
      { flag: 'wx' },
    )
    const changed = await client.callTool(request)
    expectMcpErrorContaining(
      changed,
      'Channel registrations changed. Wait for other changes to finish and retry the command. [3210]',
    )
    await writeFile(recordPath, JSON.stringify(ready))
  }

  const history = (await readFile(requestsPath, 'utf8'))
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown)
  const parentPage = {
    path: '/youtube/v3/commentThreads',
    query: { videoId: YTF.VIDEO_ID.DEFAULT },
  }
  const replyPage = { path: '/youtube/v3/comments', query: { parentId: parentCommentId } }
  expect(history).toMatchObject([
    parentPage,
    replyPage,
    { path: parentPage.path, query: { ...parentPage.query, pageToken: 'threads-last' } },
    { path: replyPage.path, query: { ...replyPage.query, pageToken: 'replies-held' } },
    { path: replyPage.path, query: { ...replyPage.query, pageToken: 'replies-last' } },
    { path: parentPage.path, query: { videoId: YTF.VIDEO_ID.HTTP_403 } },
    parentPage,
    replyPage,
  ])
}
