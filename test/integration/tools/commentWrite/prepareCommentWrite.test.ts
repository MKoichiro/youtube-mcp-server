import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { prepareCommentWrite } from '#src/tools/commentWrite/prepareCommentWrite'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { prepareCommentWriteSuite } from '#test/cases/integration/tools/commentWrite/prepareCommentWrite'
import { YTF } from '#test/fixtures/youtube'

const cases = prepareCommentWriteSuite.cases
const videoId = YTF.VIDEO_ID.DEFAULT
const expectedActiveChannelId = 'UC' + 'a'.repeat(22)
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const replyId = 'reply-3'
const text = '  Replacement\r\ntext\n'
const video = { video: `https://youtu.be/${videoId}`, expectedActiveChannelId }
const parent = { ...video, threadId, commentType: 'topLevel', commentId: parentCommentId } as const
const reply = { ...video, threadId, commentType: 'reply', commentId: replyId } as const
const post = { operation: 'post', input: { ...video, text } } as const
const respond = {
  operation: 'reply',
  input: { ...video, threadId, parentCommentId, text },
} as const
const editParent = { operation: 'update', input: { ...parent, text } } as const
const editReply = { operation: 'update', input: { ...reply, text } } as const
const deleteParent = { operation: 'delete', input: parent } as const
const deleteReply = { operation: 'delete', input: reply } as const
const videoTarget = { videoId, expectedActiveChannelId }
const parentTarget = {
  ...videoTarget,
  threadId,
  commentType: 'topLevel',
  commentId: parentCommentId,
}
const replyTarget = { ...videoTarget, threadId, commentType: 'reply', commentId: replyId }
const responseTarget = { ...videoTarget, threadId, parentCommentId }
const own = { authorChannelId: { value: expectedActiveChannelId } }
const other = {
  authorChannelId: { value: 'UC' + 'b'.repeat(22) },
  channelId: expectedActiveChannelId,
}
const imageUrl = 'https://example.com/comment.gif'
const held = { ...own, moderationStatus: 'heldForReview', textOriginal: 'Changed elsewhere' }
const signal = new AbortController().signal
const auth = new OAuth2Client({
  credentials: { access_token: 'test-access-token' },
  useAuthRequestParameters: false,
})
const send = vi.fn<typeof fetch>()
auth.transporter.defaults.fetchImplementation = (input, options) =>
  send(input, { ...options, headers: new Headers(options?.headers) })
const channel: ActiveChannelClient = {
  channelId: expectedActiveChannelId,
  youtubeClient: youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE }),
  confirmStillActive: vi.fn(),
}
const getClient = vi.fn<GetActiveChannelClient>()

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
})

/**
 * @param snippet - The parent comment's own attributes.
 * @param attributes - Overrides on the thread, including reply availability or a different video.
 * @returns A single thread with distinct thread and parent IDs.
 */
const thread = (snippet: object, attributes: object = {}) => ({
  items: [
    {
      id: threadId,
      snippet: { videoId, topLevelComment: { id: parentCommentId, snippet }, ...attributes },
    },
  ],
})

/**
 * @param snippet - Reply attributes, including the parent relationship where available.
 * @returns A single comment without a video ID.
 */
const comment = (snippet: object) => ({ items: [{ id: replyId, snippet }] })

/**
 * @param bodies - HTTP response bodies in the order of expected GET requests.
 * @returns No value. Queues the responses on the SDK's transport.
 */
const queue = (bodies: readonly unknown[]): void => {
  for (const body of bodies) {
    send.mockResolvedValueOnce(Response.json(body))
  }
}

/**
 * @param count - Number of permitted lookups before completion or rejection.
 * @returns No value. Checks the exact ordered reads and absence of writes and final confirmation.
 */
const expectLookups = (count: number): void => {
  const requests = send.mock.calls.map(([input, options]) => {
    const url = new URL(input instanceof Request ? input.url : input)
    expect(new Headers(options?.headers).get('authorization')).toBe('Bearer test-access-token')
    return [options?.method, url.pathname, url.searchParams.get('id')]
  })
  expect(requests).toStrictEqual(
    [
      ['GET', '/youtube/v3/commentThreads', threadId],
      ['GET', '/youtube/v3/comments', replyId],
    ].slice(0, count),
  )
  expect(channel.confirmStillActive).not.toHaveBeenCalled()
}

describe('prepareCommentWrite with the YouTube SDK', () => {
  it.each(
    caseRows(cases.ready, {
      post: { request: post, bodies: [], target: videoTarget, parentId: null },
      reply: {
        request: respond,
        bodies: [thread({ ...other, imageUrl }, { canReply: true })],
        target: responseTarget,
        parentId: parentCommentId,
      },
      omitted: {
        request: respond,
        bodies: [thread({})],
        target: responseTarget,
        parentId: parentCommentId,
      },
      unknown: {
        request: respond,
        bodies: [thread({}, { canReply: null })],
        target: responseTarget,
        parentId: parentCommentId,
      },
      editParent: {
        request: editParent,
        bodies: [thread({ ...held, imageUrl: '' }, { canReply: false })],
        target: parentTarget,
        parentId: null,
      },
      deleteParent: {
        request: deleteParent,
        bodies: [thread({ ...own, imageUrl }, { totalReplyCount: 9 })],
        target: parentTarget,
        parentId: null,
      },
      editReply: {
        request: editReply,
        bodies: [
          thread({ ...other, imageUrl }),
          comment({ ...held, parentId: parentCommentId, imageUrl: null }),
        ],
        target: replyTarget,
        parentId: parentCommentId,
      },
      deleteReply: {
        request: deleteReply,
        bodies: [thread({}), comment({ ...own, parentId: parentCommentId, imageUrl })],
        target: replyTarget,
        parentId: parentCommentId,
      },
    }),
  )('$name', async ({ data: { request, bodies, target, parentId } }) => {
    queue(bodies)
    const result = await prepareCommentWrite(request, getClient, signal)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal, expectedActiveChannelId)
    expectLookups(bodies.length)
    assert(result.ok)
    expect(result.data.channel).toBe(channel)
    expect(result.data.parentCommentId).toBe(parentId)
    expect(result.data.write).toStrictEqual({
      operation: request.operation,
      requestedTarget: target,
      ...(request.operation === 'delete' ? {} : { text }),
    })
  })

  it.each(
    caseRows(cases.stopped, {
      video: {
        request: editReply,
        bodies: [thread(own, { videoId: YTF.VIDEO_ID.MISSING })],
        code: 3601,
        message: 'video',
        target: replyTarget,
      },
      wrongParent: {
        request: respond,
        bodies: [
          thread(own, { topLevelComment: { id: 'different', snippet: own }, canReply: false }),
        ],
        code: 3601,
        message: 'parentCommentId',
        target: responseTarget,
      },
      nested: {
        request: { operation: 'reply', input: { ...respond.input, parentCommentId: replyId } },
        bodies: [thread(own)],
        code: 3601,
        message: 'parentCommentId',
        target: { ...responseTarget, parentCommentId: replyId },
      },
      wrongType: {
        request: { operation: 'update', input: { ...editParent.input, commentId: replyId } },
        bodies: [thread(own)],
        code: 3601,
        message: 'top-level',
        target: { ...parentTarget, commentId: replyId },
      },
      sameId: {
        request: { operation: 'delete', input: { ...reply, commentId: parentCommentId } },
        bodies: [thread(own)],
        code: 3601,
        message: 'reply',
        target: { ...replyTarget, commentId: parentCommentId },
      },
      differentThread: {
        request: editReply,
        bodies: [thread(own), comment({ ...other, parentId: 'elsewhere' })],
        code: 3601,
        message: 'reply',
        target: replyTarget,
      },
      noParent: {
        request: deleteReply,
        bodies: [thread(own), comment(own)],
        code: 3601,
        message: 'reply',
        target: replyTarget,
      },
      otherParent: {
        request: editParent,
        bodies: [thread({ ...other, imageUrl })],
        code: 3602,
        message: 'selected channel',
        target: parentTarget,
      },
      otherReply: {
        request: deleteReply,
        bodies: [thread(own), comment({ ...other, parentId: parentCommentId })],
        code: 3602,
        message: 'selected channel',
        target: replyTarget,
      },
      noAuthor: {
        request: deleteParent,
        bodies: [thread({ channelId: expectedActiveChannelId })],
        code: 3603,
        message: 'verify the author',
        target: parentTarget,
      },
      nullAuthor: {
        request: editReply,
        bodies: [
          thread(own),
          comment({ parentId: parentCommentId, authorChannelId: { value: null } }),
        ],
        code: 3603,
        message: 'verify the author',
        target: replyTarget,
      },
      disabled: {
        request: respond,
        bodies: [thread(own, { canReply: false })],
        code: 3604,
        message: 'cannot reply',
        target: responseTarget,
      },
      parentImage: {
        request: editParent,
        bodies: [thread({ ...own, imageUrl })],
        code: 3605,
        message: 'image',
        target: parentTarget,
      },
      replyImage: {
        request: editReply,
        bodies: [thread(own), comment({ ...own, parentId: parentCommentId, imageUrl })],
        code: 3605,
        message: 'image',
        target: replyTarget,
      },
      missingThread: {
        request: editReply,
        bodies: [{ items: [] }],
        code: 3014,
        message: 'comment thread',
        target: replyTarget,
      },
      missingReply: {
        request: editReply,
        bodies: [thread(own), { items: [] }],
        code: 3014,
        message: 'reply',
        target: replyTarget,
      },
    } as const),
  )('$name', async ({ data: { request, bodies, target, code, message } }) => {
    queue(bodies)
    const result = await prepareCommentWrite(request, getClient, signal)
    expectLookups(bodies.length)
    assert(!result.ok)
    expect(result.error.code).toBe(code)
    expect(result.error.message).toContain(message)
    expect(result.data).toStrictEqual(target)
  })

  it(caseTitle(cases.invalidVideo), async () => {
    const result = await prepareCommentWrite(
      { operation: 'post', input: { ...post.input, video: 'bad reference' } },
      getClient,
      signal,
    )
    expect(result).toMatchObject({ ok: false, error: { code: 2001 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expectLookups(0)
  })

  it(caseTitle(cases.channelMismatch), async () => {
    const mismatch = failure(EN.AUTH_EXPECTED_CHANNEL_MISMATCH)
    getClient.mockResolvedValueOnce(mismatch)
    const result = await prepareCommentWrite(editReply, getClient, signal)
    assert(!result.ok)
    expect(result.error).toBe(mismatch.error)
    expect(result.error.code).toBe(3237)
    expect(result.error.message).toContain('list-connected-channels')
    expect(result.data).toStrictEqual(replyTarget)
    expectLookups(0)
  })

  it(caseTitle(cases.disconnected), async () => {
    send.mockRejectedValueOnce(new Error('private transport exception'))
    const result = await prepareCommentWrite(editReply, getClient, signal)
    assert(!result.ok)
    expect(result.error.name).toBe(EN.YOUTUBE_NETWORK_ERROR)
    expect(result.error).not.toHaveProperty('cause')
    expect(result.data).toStrictEqual(replyTarget)
    expectLookups(1)
  })

  it.each(caseRows(cases.cancelled, { before: 0, authorization: 1, thread: 2, reply: 3 }))(
    '$name',
    async ({ data: stage }) => {
      const controller = new AbortController()
      const reason = new Error('cancelled')
      if (stage === 0) {
        controller.abort(reason)
      } else if (stage === 1) {
        getClient.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(success(channel))
        })
      } else {
        if (stage === 3) {
          queue([thread(own)])
        }
        send.mockImplementationOnce(() => {
          controller.abort(reason)
          return Promise.resolve(Response.json({ items: [] }))
        })
      }
      await expect(prepareCommentWrite(editReply, getClient, controller.signal)).rejects.toBe(
        reason,
      )
      expect(getClient).toHaveBeenCalledTimes(stage === 0 ? 0 : 1)
      expectLookups(Math.max(0, stage - 1))
    },
  )
})
