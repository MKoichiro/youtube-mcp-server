import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'

import type { Client } from '@modelcontextprotocol/client'
import { assert, expect } from 'vitest'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { listCommentThreadsOutputSchema } from '#src/tools/listCommentThreads/schema/structuredContentSchema'
import { listConnectedChannelsOutputSchema } from '#src/tools/listConnectedChannels/schema/structuredContentSchema'
import { postCommentOutputSchema } from '#src/tools/postComment/schema/structuredContentSchema'
import { replyToCommentOutputSchema } from '#src/tools/replyToComment/schema/structuredContentSchema'
import {
  parentText,
  postingChannel,
  replyText,
  returnedReply,
  secondChannel,
} from '#test/fixtures/commentWriteE2eGoogle'
import { YTF } from '#test/fixtures/youtube'

const { DEFAULT: video, HTTP_403, MISSING, LONG } = YTF.VIDEO_ID
const ready = {
  version: 1,
  status: 'ready',
  activeChannelId: postingChannel,
  clientConfig: { clientId: 'fixture-id', clientSecret: 'fixture-secret' },
  channels: [
    {
      channelId: postingChannel,
      displayName: 'fixture-stored-name',
      refreshToken: 'fixture-write-refresh',
    },
    { channelId: secondChannel, displayName: null, refreshToken: 'fixture-refresh' },
  ],
} satisfies AuthStoreState
const switched = { ...ready, activeChannelId: secondChannel }
const requestOptions = { timeout: 15_000 }

/**
 * Execute a tool and compare its two representations across the MCP connection.
 *
 * @param client - Connected client.
 * @param name - Public tool name.
 * @param input - Arguments for this call.
 * @param expected - Expected fields of the structured result.
 * @param isError - Expected MCP error flag. Defaults to success.
 * @returns The structured result after checking it against the JSON text.
 */
const call = async (
  client: Client,
  name: string,
  input: Record<string, unknown>,
  expected: object,
  isError = false,
) => {
  const result = await client.callTool({ name, arguments: input }, requestOptions)
  expect(result.isError, name).toBe(isError)
  expect(result.structuredContent, name).toMatchObject(expected)
  expect(result.content).toStrictEqual([
    { type: 'text', text: JSON.stringify(result.structuredContent) },
  ])
  return result.structuredContent
}

/**
 * Use the selected channel and IDs supplied by earlier calls, including a held reply.
 *
 * @param client - Connected client for the built server.
 * @param recordPath - Synthetic channel registrations read by this server.
 * @returns After editing and deleting both types of comment.
 */
export const exerciseCommentWrites = async (client: Client, recordPath: string): Promise<void> => {
  await client.listTools(undefined, requestOptions)
  await call(client, 'list-connected-channels', {}, { activeChannelId: null, channels: [] })
  await writeFile(recordPath, JSON.stringify(ready), { flag: 'wx' })
  const listing = await call(
    client,
    'list-connected-channels',
    {},
    {
      activeChannelId: postingChannel,
      channels: ready.channels.map(({ channelId }) => ({
        channelId,
        channelTitle: 'Public ' + channelId,
      })),
    },
  )
  const { activeChannelId: expectedActiveChannelId } =
    listConnectedChannelsOutputSchema.parse(listing)
  assert(expectedActiveChannelId)
  const identity = { video, expectedActiveChannelId }
  const posted = postCommentOutputSchema.parse(
    await call(
      client,
      'post-comment',
      { ...identity, text: parentText },
      {
        status: 'posted',
        commentType: 'topLevel',
        parentCommentId: null,
        authorChannelId: postingChannel,
        threadId: 'thread-A',
        commentId: 'parent-A',
        videoId: video,
        textMatches: true,
        returnedText: null,
        moderationStatus: 'published',
        error: null,
      },
    ),
  )
  assert(posted.status === 'posted')
  const page = await call(
    client,
    'list-comment-threads',
    { video: posted.videoId },
    {
      threads: [
        {
          threadId: posted.threadId,
          parentCommentId: posted.commentId,
          videoId: video,
          text: parentText,
        },
      ],
    },
  )
  const [row] = listCommentThreadsOutputSchema.parse(page).threads
  assert(row)
  const { threadId, parentCommentId } = row
  const replied = replyToCommentOutputSchema.parse(
    await call(
      client,
      'reply-to-comment',
      {
        video: row.videoId,
        expectedActiveChannelId,
        threadId,
        parentCommentId,
        text: replyText,
      },
      {
        status: 'replied',
        commentType: 'reply',
        threadId,
        parentCommentId,
        commentId: 'reply-A',
        authorChannelId: postingChannel,
        textMatches: false,
        returnedText: returnedReply,
        moderationStatus: 'heldForReview',
        error: null,
      },
    ),
  )
  assert(replied.status === 'replied')
  await call(
    client,
    'list-comment-replies',
    { parentCommentId },
    { parentCommentId, replies: [], nextCursor: null },
  )

  // Use the creation result for the held reply. It is absent from the public listing.
  const targets = [replied, posted]
  for (const { commentId, commentType, parentCommentId, moderationStatus } of targets) {
    const input = { ...identity, threadId, commentType, commentId }
    const expected = {
      videoId: video,
      threadId,
      commentId,
      commentType,
      parentCommentId,
      authorChannelId: postingChannel,
      error: null,
    }
    await call(
      client,
      'update-comment',
      { ...input, text: 'fixture-edit-' + commentId },
      {
        ...expected,
        status: 'updated',
        moderationStatus,
        returnedText: null,
      },
    )
    await call(client, 'delete-comment', input, { ...expected, status: 'deleted' })
  }
}

/**
 * Check the final API history for a post, a held reply, and edits and deletions of both.
 *
 * @param requestsPath - Log written at the SDK fetch boundary.
 * @returns After verifying the order, targets and counts of all requests.
 */
export const expectCommentWrites = async (requestsPath: string): Promise<void> => {
  const thread = { method: 'GET', path: '/youtube/v3/commentThreads', query: { id: 'thread-A' } }
  const reply = { method: 'GET', path: '/youtube/v3/comments', query: { id: 'reply-A' } }
  expect(await readRequestHistory(requestsPath)).toMatchObject([
    {
      method: 'GET',
      path: '/youtube/v3/channels',
      query: { id: postingChannel + ',' + secondChannel },
    },
    { method: 'POST', path: thread.path },
    { method: 'GET', path: thread.path, query: { videoId: video } },
    thread,
    { method: 'POST', path: reply.path },
    { method: 'GET', path: reply.path, query: { parentId: 'parent-A' } },
    thread,
    reply,
    { method: 'PUT', path: reply.path, bodyId: 'reply-A' },
    thread,
    reply,
    { method: 'DELETE', path: reply.path, query: { id: 'reply-A' } },
    thread,
    { method: 'PUT', path: reply.path, bodyId: 'parent-A' },
    thread,
    { method: 'DELETE', path: reply.path, query: { id: 'parent-A' } },
  ])
}

/**
 * Check the difference between preflight stops, rejection, lost confirmation and cancellation.
 *
 * @param client - Connected client for a separate server with synthetic Google responses.
 * @param recordPath - Path to the credential fixture and prefix for cancellation markers.
 * @returns After the final pending submission receives cancellation at the SDK boundary.
 */
export const exerciseCommentFailures = async (
  client: Client,
  recordPath: string,
): Promise<void> => {
  await client.listTools(undefined, requestOptions)
  const extra = Array.from({ length: 49 }, (_, index) => ({
    channelId: 'UC' + String(index).padStart(22, '0'),
    displayName: null,
    refreshToken: 'unused-' + String(index),
  }))
  const channels = [ready.channels[0], ...extra, ready.channels[1]]
  await writeFile(recordPath, JSON.stringify({ ...ready, channels }), { flag: 'wx' })
  const partial = listConnectedChannelsOutputSchema.parse(
    await call(
      client,
      'list-connected-channels',
      {},
      {
        activeChannelId: postingChannel,
        error: { code: 3007 },
      },
      true,
    ),
  )
  expect(partial.channels).toHaveLength(51)
  expect(partial.channels[0]).toEqual({
    channelId: postingChannel,
    channelTitle: 'Public ' + postingChannel,
  })
  expect(partial.channels[50]).toEqual({ channelId: secondChannel, channelTitle: null })
  const identity = { video, expectedActiveChannelId: postingChannel }
  const post = { ...identity, text: parentText }
  await writeFile(recordPath, JSON.stringify(switched))
  await call(client, 'post-comment', post, { status: 'notExecuted', error: { code: 3237 } }, true)
  await writeFile(recordPath, JSON.stringify(ready))
  await call(
    client,
    'delete-comment',
    {
      ...identity,
      threadId: 'thread-other',
      commentType: 'topLevel',
      commentId: 'parent-other',
    },
    { status: 'notExecuted', error: { code: 3602 } },
    true,
  )
  await writeFile(recordPath + '.next', JSON.stringify(switched), { flag: 'wx' })
  await call(
    client,
    'reply-to-comment',
    {
      ...identity,
      threadId: 'thread-switch',
      parentCommentId: 'parent-A',
      text: replyText,
    },
    { status: 'notExecuted', error: { code: 3210 } },
    true,
  )
  await writeFile(recordPath, JSON.stringify(ready))
  await call(
    client,
    'post-comment',
    { ...post, video: HTTP_403 },
    {
      status: 'failed',
      requestedTarget: { videoId: HTTP_403 },
      error: { code: 3013 },
    },
    true,
  )
  await call(
    client,
    'post-comment',
    { ...post, video: MISSING },
    {
      status: 'unconfirmed',
      requestedTarget: { videoId: MISSING },
      error: { code: 3606 },
    },
    true,
  )

  const controller = new AbortController()
  const pending = client.callTool(
    { name: 'post-comment', arguments: { ...post, video: LONG } },
    { ...requestOptions, signal: controller.signal },
  )
  const outcome = pending.catch((error: unknown) => error)
  try {
    await expect.poll(() => existsSync(recordPath + '.started'), { timeout: 8_000 }).toBe(true)
    controller.abort('fixture-comment-cancellation')
    const error = await outcome
    assert(error instanceof Error)
    expect(error.message).toContain('fixture-comment-cancellation')
    await expect.poll(() => existsSync(recordPath + '.aborted'), { timeout: 8_000 }).toBe(true)
  } finally {
    controller.abort()
  }
}

/**
 * @param requestsPath - Ordered SDK request log for this child.
 * @returns All recorded API calls after the server has stopped.
 */
const readRequestHistory = async (requestsPath: string): Promise<unknown[]> =>
  (await readFile(requestsPath, 'utf8'))
    .trimEnd()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown)

/**
 * @param requestsPath - Ordered SDK request log for the error scenario.
 * @returns After checking no submission on failed checks and one per dispatched operation.
 */
export const expectCommentFailures = async (requestsPath: string): Promise<void> => {
  const channels = { method: 'GET', path: '/youtube/v3/channels' }
  const path = '/youtube/v3/commentThreads'
  const post = { method: 'POST', path }
  expect(await readRequestHistory(requestsPath)).toMatchObject([
    channels,
    { ...channels, query: { id: secondChannel } },
    { method: 'GET', path, query: { id: 'thread-other' } },
    { method: 'GET', path, query: { id: 'thread-switch' } },
    post,
    post,
    post,
  ])
}
