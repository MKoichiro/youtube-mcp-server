import type { RequestListener, ServerResponse } from 'node:http'
import { text } from 'node:stream/consumers'

import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { assert, describe, expect, it, onTestFinished, vi } from 'vitest'

import { confirmActiveChannel } from '#src/auth/channelAccess/confirmActiveChannel'
import type { ActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import type { PreparedCommentWrite } from '#src/commentWrite'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { prepareCommentWrite } from '#src/tools/commentWrite/prepareCommentWrite'
import { sendCommentWrite } from '#src/youtubeDataApi/comments/sendCommentWrite'
import { caseRows } from '#test/cases/helpers'
import { commentWriteHttpSuite } from '#test/cases/integration/youtubeDataApi/comments/sendCommentWrite'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'

const cases = commentWriteHttpSuite.cases
const videoId = YTF.VIDEO_ID.DEFAULT
const expectedActiveChannelId = 'UC' + 'a'.repeat(22)
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const replyId = 'reply-3'
const textOriginal = '  One\r\nTwo\n '
const video = { videoId, expectedActiveChannelId }
const replyTarget = { ...video, threadId, commentType: 'reply', commentId: replyId } as const
const snippet = { textOriginal, authorChannelId: { value: expectedActiveChannelId } }
const replyResponse = { id: replyId, snippet: { ...snippet, parentId: parentCommentId } }
const commentPath = '/youtube/v3/comments'
const threadPath = '/youtube/v3/commentThreads'
const signal = new AbortController().signal

const writes = {
  post: {
    prepared: {
      write: { operation: 'post', requestedTarget: video, text: textOriginal },
      parentCommentId: null,
    },
    method: 'POST',
    path: threadPath,
    query: { part: 'snippet' },
    body: { snippet: { videoId, topLevelComment: { snippet: { textOriginal } } } },
    response: {
      id: threadId,
      snippet: { videoId, topLevelComment: { id: parentCommentId, snippet } },
    },
    status: 'posted',
  },
  reply: {
    prepared: {
      write: {
        operation: 'reply',
        requestedTarget: { ...video, threadId, parentCommentId },
        text: textOriginal,
      },
      parentCommentId,
    },
    method: 'POST',
    path: commentPath,
    query: { part: 'snippet' },
    body: { snippet: { parentId: parentCommentId, textOriginal } },
    response: replyResponse,
    status: 'replied',
  },
  update: {
    prepared: {
      write: { operation: 'update', requestedTarget: replyTarget, text: textOriginal },
      parentCommentId,
    },
    method: 'PUT',
    path: commentPath,
    query: { part: 'snippet' },
    body: { id: replyId, snippet: { textOriginal } },
    response: replyResponse,
    status: 'updated',
  },
  delete: {
    prepared: {
      write: { operation: 'delete', requestedTarget: replyTarget },
      parentCommentId,
    },
    method: 'DELETE',
    path: commentPath,
    query: { id: replyId },
    body: null,
    response: null,
    status: 'deleted',
  },
} as const satisfies Record<
  string,
  {
    prepared: Omit<PreparedCommentWrite, 'channel'>
    method: string
    path: string
    query: Record<string, string>
    body: object | null
    response: object | null
    status: string
  }
>

/**
 * Set up real SDK requests with a local token and an observable refresh callback.
 *
 * @param handler - Controls each response at the loopback endpoint.
 * @returns A promise resolving to the endpoint, client and spies for verifying dispatch order.
 */
const start = async (handler: RequestListener) => {
  const received = vi.fn(handler)
  const server = await createYoutubeHttpServer(received)
  onTestFinished(server.close)
  const auth = new OAuth2Client({
    credentials: { access_token: 'original-token' },
    useAuthRequestParameters: false,
  })
  const refresh = vi.fn(() =>
    Promise.resolve({
      access_token: 'refreshed-token',
      expiry_date: Date.now() + 3_600_000,
    }),
  )
  auth.refreshHandler = refresh
  const confirm = vi
    .fn<ActiveChannelClient['confirmStillActive']>()
    .mockResolvedValue(success(undefined))
  const channel: ActiveChannelClient = {
    channelId: expectedActiveChannelId,
    youtubeClient: youtube({ version: 'v3', auth, rootUrl: server.rootUrl }),
    confirmStillActive: confirm,
  }
  return { server, auth, channel, received, refresh, confirm }
}

describe('sendCommentWrite with the YouTube SDK', () => {
  it.each(caseRows(cases.success, writes))('$name', async ({ data }) => {
    const bodies: Promise<string>[] = []
    const { server, channel, received, confirm, refresh } = await start((incoming, outgoing) => {
      bodies.push(text(incoming))
      if (data.response === null) {
        outgoing.writeHead(204).end()
      } else {
        outgoing.end(JSON.stringify(data.response))
      }
    })
    const result = await sendCommentWrite({ ...data.prepared, channel }, signal)
    expect(result.status).toBe(data.status)
    expect(confirm).toHaveBeenCalledOnce()
    expect(confirm).toHaveBeenCalledBefore(received)
    expect(refresh).not.toHaveBeenCalled()
    expect(received.mock.calls.map(([request]) => request.headers.authorization)).toStrictEqual([
      'Bearer original-token',
    ])
    expect(
      server.requests.map(({ method, url }) => [method, url.pathname, [...url.searchParams]]),
    ).toStrictEqual([[data.method, data.path, Object.entries(data.query)]])
    const [body] = await Promise.all(bodies)
    if (data.body === null) {
      expect(body).toBe('')
    } else {
      assert(body)
      expect(JSON.parse(body)).toStrictEqual(data.body)
    }
  })

  it.each(
    caseRows(cases.parent, {
      none: { totalReplyCount: 0 },
      some: { totalReplyCount: 2 },
      unknown: {},
    }),
  )('$name', async ({ data }) => {
    const topLevelComment = { id: parentCommentId, snippet }
    const thread = { id: threadId, snippet: { videoId, topLevelComment, ...data } }
    const { server, channel, confirm } = await start((request, response) => {
      if (request.method === 'GET') {
        response.end(JSON.stringify({ items: [thread] }))
      } else {
        response.writeHead(204).end()
      }
    })
    const prepared = await prepareCommentWrite(
      {
        operation: 'delete',
        input: {
          video: videoId,
          expectedActiveChannelId,
          threadId,
          commentType: 'topLevel',
          commentId: parentCommentId,
        },
      },
      () => Promise.resolve(success(channel)),
      signal,
    )
    assert(prepared.ok)
    const result = await sendCommentWrite(prepared.data, signal)
    expect(result.status).toBe('deleted')
    expect(confirm).toHaveBeenCalledOnce()
    expect(
      server.requests.map(({ method, url }) => [method, url.pathname, url.searchParams.get('id')]),
    ).toStrictEqual([
      ['GET', threadPath, threadId],
      ['DELETE', commentPath, parentCommentId],
    ])
    expect([...(server.requests[1]?.url.searchParams ?? [])]).toStrictEqual([
      ['id', parentCommentId],
    ])
  })

  it.each(caseRows(cases.selection, { changed: 3210, unavailable: 3204 }))(
    '$name',
    async ({ data: code }) => {
      const other = 'UC' + 'b'.repeat(22)
      const record = JSON.stringify({
        status: 'ready',
        version: 1,
        clientConfig: { clientId: 'example-id', clientSecret: 'example-secret' },
        activeChannelId: other,
        channels: [expectedActiveChannelId, other].map((channelId) => ({
          channelId,
          displayName: null,
          refreshToken: 'example-token-' + channelId,
        })),
      })
      const read = vi.fn(() =>
        Promise.resolve(code === 3210 ? success(record) : failure(EN.AUTH_STORE_UNAVAILABLE)),
      )
      const { server, channel, confirm } = await start((_request, response) => response.end())
      confirm.mockImplementation(() => confirmActiveChannel(read, channel.channelId, signal))
      const result = await sendCommentWrite({ ...writes.post.prepared, channel }, signal)
      expect(result).toMatchObject({ status: 'notExecuted', error: { code } })
      expect(read).toHaveBeenCalledOnce()
      expect(server.requests).toHaveLength(0)
    },
  )

  it.each(caseRows(cases.cancelled, { before: true, during: false }))(
    '$name',
    async ({ data: before }) => {
      const controller = new AbortController()
      const reason = new Error('cancel before dispatch')
      const { server, channel, confirm } = await start((_request, response) => response.end())
      if (before) {
        controller.abort(reason)
      }
      confirm.mockImplementationOnce(() => {
        controller.abort(reason)
        return Promise.resolve(success(undefined))
      })
      await expect(
        sendCommentWrite({ ...writes.update.prepared, channel }, controller.signal),
      ).rejects.toBe(reason)
      expect(confirm).toHaveBeenCalledTimes(before ? 0 : 1)
      expect(server.requests).toHaveLength(0)
    },
  )

  for (const [group, httpStatus, code] of [
    [cases.unauthorized, 401, 3003],
    [cases.forbidden, 403, 3009],
    [cases.unavailable, 503, 3606],
    [cases.temporary, 307, 3606],
    [cases.permanent, 308, 3606],
  ] as const) {
    it.each(caseRows(group, writes))('$name', async ({ data: { prepared, method, path } }) => {
      const { server, channel, refresh, confirm } = await start((incoming, outgoing) => {
        if (incoming.url === '/destination') {
          outgoing.end('{}')
          return
        }
        if (httpStatus === 307 || httpStatus === 308) {
          outgoing.setHeader('location', '/destination')
        }
        outgoing.writeHead(httpStatus).end('{}')
      })
      const result = await sendCommentWrite({ ...prepared, channel }, signal)
      expect(result).toMatchObject({
        status: code === 3606 ? 'unconfirmed' : 'failed',
        error: { code },
      })
      expect(
        server.requests.map((request) => [request.method, request.url.pathname]),
      ).toStrictEqual([[method, path]])
      expect(confirm).toHaveBeenCalledOnce()
      expect(refresh).not.toHaveBeenCalled()
    })
  }

  it.each(
    caseRows(cases.interrupted, {
      disconnected: { phase: 'disconnected', expected: 'connection lost' },
      partial: { phase: 'partial', expected: 'unreadable response' },
      deadline: { phase: 'deadline', expected: 'deadline exceeded' },
      bodyDeadline: { phase: 'bodyDeadline', expected: 'deadline exceeded' },
      bodyCancelled: { phase: 'bodyCancelled' },
    } as const),
  )('$name', async ({ data }) => {
    const { phase } = data
    const caller = new AbortController()
    const deadline = new AbortController()
    const reason = new Error('caller cancelled the write')
    let pending: ServerResponse
    const { server, channel, auth, refresh } = await start((request, response) => {
      if (phase === 'disconnected') {
        request.socket.destroy()
      } else if (phase === 'deadline') {
        deadline.abort()
      } else {
        pending = response
        response.writeHead(200).write('{"id":')
      }
    })
    // The endpoint leaves the JSON incomplete. Interrupt only after the SDK receives the headers
    // and its consumer has had a turn to start waiting for the rest of the body.
    auth.transporter.interceptors.response.add({
      /**
       * @param response - Actual SDK response with its body stream.
       * @returns The unchanged response, allowing the SDK to begin reading it.
       */
      resolved: (response) => {
        setImmediate(() => {
          if (phase === 'partial') {
            pending.destroy()
          } else if (phase === 'bodyDeadline') {
            deadline.abort()
          } else {
            caller.abort(reason)
          }
        })
        return Promise.resolve(response)
      },
    })
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal)
    const result = sendCommentWrite({ ...writes.reply.prepared, channel }, caller.signal)
    if (phase === 'bodyCancelled') {
      await expect(result).rejects.toBe(reason)
    } else {
      await expect(result).resolves.toMatchObject({
        status: 'unconfirmed',
        error: { code: 3606, params: { operation: 'reply', reason: data.expected } },
      })
    }
    expect(timer).toHaveBeenCalledWith(10_000)
    expect(server.requests.map(({ method, url }) => [method, url.pathname])).toStrictEqual([
      ['POST', commentPath],
    ])
    expect(refresh).not.toHaveBeenCalled()
  })
})
