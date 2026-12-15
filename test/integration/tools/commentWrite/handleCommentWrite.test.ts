import { youtube } from '@googleapis/youtube'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { handleDeleteComment } from '#src/tools/deleteComment/handleDeleteComment'
import { handlePostComment } from '#src/tools/postComment/handlePostComment'
import { handleReplyToComment } from '#src/tools/replyToComment/handleReplyToComment'
import { handleUpdateComment } from '#src/tools/updateComment/handleUpdateComment'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleCommentWriteSuite } from '#test/cases/integration/tools/commentWrite/handleCommentWrite'
import { YTF } from '#test/fixtures/youtube'

const cases = handleCommentWriteSuite.cases
const videoId = YTF.VIDEO_ID.DEFAULT
const expectedActiveChannelId = 'UC' + 'a'.repeat(22)
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const replyId = 'reply-3'
const text = '  Original\r\ntext\n'
const different = '  Changed text.\n'
const privateDetail = 'private transport detail'
const video = { video: 'https://youtu.be/' + videoId, expectedActiveChannelId }
const parent = { threadId, commentType: 'topLevel', commentId: parentCommentId } as const
const reply = { threadId, commentType: 'reply', commentId: replyId } as const
const videoTarget = { videoId, expectedActiveChannelId }
const authorChannelId = { value: expectedActiveChannelId }
const topLevelComment = { id: parentCommentId, snippet: { authorChannelId } }
const threadLookup = { items: [{ id: threadId, snippet: { videoId, topLevelComment } }] }
const replyLookup = {
  items: [{ id: replyId, snippet: { parentId: parentCommentId, authorChannelId } }],
}
const parentResult = {
  ...parent,
  videoId,
  parentCommentId: null,
  authorChannelId: expectedActiveChannelId,
  error: null,
}
const replyResult = {
  ...reply,
  videoId,
  parentCommentId,
  authorChannelId: expectedActiveChannelId,
  error: null,
}
const signal = new AbortController().signal
const auth = new OAuth2Client({
  credentials: { access_token: 'test-access-token' },
  useAuthRequestParameters: false,
})
const send = vi.fn<typeof fetch>()
auth.transporter.defaults.fetchImplementation = (url, options) => send(url, options)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const channel: ActiveChannelClient = {
  channelId: expectedActiveChannelId,
  youtubeClient: youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE }),
  confirmStillActive: confirm,
}
const getClient = vi.fn<GetActiveChannelClient>()

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(success(channel))
  confirm.mockResolvedValue(success(undefined))
})

const operations = {
  post: {
    run: () => handlePostComment({ ...video, text }, getClient, signal),
    target: videoTarget,
    reads: [],
    method: 'POST',
  },
  reply: {
    run: () =>
      handleReplyToComment({ ...video, threadId, parentCommentId, text }, getClient, signal),
    target: { ...videoTarget, threadId, parentCommentId },
    reads: [threadLookup],
    method: 'POST',
  },
  editParent: {
    run: () => handleUpdateComment({ ...video, ...parent, text }, getClient, signal),
    target: { ...videoTarget, ...parent },
    reads: [threadLookup],
    method: 'PUT',
  },
  editReply: {
    run: () => handleUpdateComment({ ...video, ...reply, text }, getClient, signal),
    target: { ...videoTarget, ...reply },
    reads: [threadLookup, replyLookup],
    method: 'PUT',
  },
  deleteParent: {
    run: () => handleDeleteComment({ ...video, ...parent }, getClient, signal),
    target: { ...videoTarget, ...parent },
    reads: [threadLookup],
    method: 'DELETE',
  },
  deleteReply: {
    run: () => handleDeleteComment({ ...video, ...reply }, getClient, signal),
    target: { ...videoTarget, ...reply },
    reads: [threadLookup, replyLookup],
    method: 'DELETE',
  },
} as const
const { post, reply: respond, editParent, editReply, deleteParent, deleteReply } = operations
const failureOperations = { post, reply: respond, editReply, deleteParent }
type Operation = (typeof operations)[keyof typeof operations]

/**
 * @param operation - One of the six valid combinations of action and target.
 * @returns No value. Queues only the required preflight reads on the SDK transport.
 */
const queueLookups = (operation: Operation): void => {
  for (const body of operation.reads) {
    send.mockResolvedValueOnce(Response.json(body))
  }
}

/**
 * @param operation - Operation expected to reach the write method exactly once.
 * @returns No value. Verifies authorization, final selection and ordered request counts.
 */
const expectDispatch = (operation: Operation): void => {
  expect(getClient).toHaveBeenCalledExactlyOnceWith('write', signal, expectedActiveChannelId)
  expect(confirm).toHaveBeenCalledOnce()
  expect(send.mock.calls.map(([, options]) => options?.method)).toStrictEqual([
    ...operation.reads.map(() => 'GET'),
    operation.method,
  ])
  const lastRead = send.mock.invocationCallOrder[operation.reads.length - 1]
  if (lastRead !== undefined) {
    expect(lastRead).toBeLessThan(confirm.mock.invocationCallOrder[0]!)
  }
  expect(confirm.mock.invocationCallOrder[0]).toBeLessThan(
    send.mock.invocationCallOrder[operation.reads.length]!,
  )
}

/**
 * @param operation - Operation whose requested identifiers should remain in the result.
 * @param status - Expected stage of failure.
 * @param code - Public error number for the failure.
 * @param returnedText - Original text for an edit mismatch, otherwise null.
 * @returns A promise resolving to the original error after checking the complete public failure.
 */
const expectFailure = async (
  operation: Operation,
  status: 'notExecuted' | 'failed' | 'unconfirmed',
  code: number,
  returnedText: string | null = null,
) => {
  const result = await operation.run()
  assert(!result.ok)
  expect(result.error.code).toBe(code)
  expect(result.data).toStrictEqual({
    status,
    requestedTarget: operation.target,
    ...(operation.method === 'DELETE' ? {} : { returnedText }),
    error: { code, message: result.error.message },
  })
  expect(result.error.message).not.toContain(text)
  expect(result.error.message).not.toContain(privateDetail)
  expect(result.error).not.toHaveProperty('cause')
  return result.error
}

describe('comment write handlers with the YouTube SDK', () => {
  it.each(
    caseRows(cases.success, {
      post: {
        operation: post,
        body: {
          id: threadId,
          snippet: {
            videoId,
            topLevelComment: { id: parentCommentId, snippet: { textOriginal: text } },
          },
        },
        expected: {
          ...parentResult,
          status: 'posted',
          authorChannelId: null,
          moderationStatus: 'published',
          textMatches: true,
          returnedText: null,
        },
      },
      reply: {
        operation: respond,
        body: {
          id: replyId,
          snippet: {
            parentId: parentCommentId,
            authorChannelId,
            textOriginal: different,
            moderationStatus: 'heldForReview',
          },
        },
        expected: {
          ...replyResult,
          status: 'replied',
          moderationStatus: 'heldForReview',
          textMatches: false,
          returnedText: different,
        },
      },
      editParent: {
        operation: editParent,
        body: { id: parentCommentId, snippet: { textOriginal: text } },
        expected: {
          ...parentResult,
          status: 'updated',
          moderationStatus: 'published',
          returnedText: null,
        },
      },
      editReply: {
        operation: editReply,
        body: { id: replyId, snippet: { textOriginal: text, moderationStatus: null } },
        expected: {
          ...replyResult,
          status: 'updated',
          moderationStatus: 'unknown',
          returnedText: null,
        },
      },
      deleteParent: {
        operation: deleteParent,
        body: null,
        expected: { ...parentResult, status: 'deleted' },
      },
      deleteReply: {
        operation: deleteReply,
        body: null,
        expected: { ...replyResult, status: 'deleted' },
      },
    }),
  )('$name', async ({ data: { operation, body, expected } }) => {
    queueLookups(operation)
    send.mockResolvedValueOnce(
      body === null ? new Response(null, { status: 204 }) : Response.json(body),
    )
    expect(await operation.run()).toStrictEqual(success(expected))
    expectDispatch(operation)
  })

  it(caseTitle(cases.invalid), async () => {
    const result = await handlePostComment(
      { ...video, video: 'bad reference', text },
      getClient,
      signal,
    )
    expect(result).toMatchObject({ ok: false, error: { code: 2001 } })
    expect(result).not.toHaveProperty('data')
    expect(getClient).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.mismatch, failureOperations))('$name', async ({ data: operation }) => {
    const mismatch = failure(EN.AUTH_EXPECTED_CHANNEL_MISMATCH)
    getClient.mockResolvedValueOnce(mismatch)
    expect(await expectFailure(operation, 'notExecuted', 3237)).toBe(mismatch.error)
    expect(confirm).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.before, {
      readDenied: { stage: 'thread', code: 3003, count: 1 },
      disconnected: { stage: 'disconnect', code: 3002, count: 1 },
      noReply: { stage: 'reply', code: 3014, count: 2 },
      changed: { stage: 'final', code: 3210, count: 2 },
    }),
  )('$name', async ({ data: { stage, code, count } }) => {
    if (stage === 'thread') {
      send.mockResolvedValueOnce(Response.json({}, { status: 401 }))
    } else if (stage === 'disconnect') {
      send.mockRejectedValueOnce(new Error(privateDetail))
    } else if (stage === 'reply') {
      send
        .mockResolvedValueOnce(Response.json(threadLookup))
        .mockResolvedValueOnce(Response.json({ items: [] }))
    } else {
      queueLookups(editReply)
      confirm.mockResolvedValueOnce(failure(EN.AUTH_REGISTRATION_CHANGED))
    }
    await expectFailure(editReply, 'notExecuted', code)
    expect(confirm).toHaveBeenCalledTimes(stage === 'final' ? 1 : 0)
    expect(send.mock.calls.map(([, options]) => options?.method)).toEqual(
      Array<string>(count).fill('GET'),
    )
  })

  it.each(
    caseRows(cases.rejected, {
      post: { operation: post, status: 403, reason: 'commentsDisabled', code: 3013 },
      reply: { operation: respond, status: 404, reason: 'parentCommentNotFound', code: 3014 },
      editReply: { operation: editReply, status: 404, reason: 'commentNotFound', code: 3014 },
      deleteParent: {
        operation: deleteParent,
        status: 400,
        reason: 'processingFailure',
        code: 3607,
      },
    }),
  )('$name', async ({ data: { operation, status, reason, code } }) => {
    queueLookups(operation)
    send.mockResolvedValueOnce(
      Response.json({ error: { message: privateDetail, errors: [{ reason }] } }, { status }),
    )
    await expectFailure(operation, 'failed', code)
    expectDispatch(operation)
  })

  it.each(caseRows(cases.interrupted, failureOperations))('$name', async ({ data: operation }) => {
    queueLookups(operation)
    send.mockRejectedValueOnce(new Error(privateDetail))
    await expectFailure(operation, 'unconfirmed', 3606)
    expectDispatch(operation)
  })

  it.each(
    caseRows(cases.edited, {
      different: { id: replyId, textOriginal: different, returnedText: different },
      empty: { id: replyId, textOriginal: '', returnedText: '' },
      wrong: { id: 'another', textOriginal: privateDetail, returnedText: null },
    }),
  )('$name', async ({ data: { id, textOriginal, returnedText } }) => {
    queueLookups(editReply)
    send.mockResolvedValueOnce(Response.json({ id, snippet: { textOriginal } }))
    await expectFailure(editReply, 'unconfirmed', 3606, returnedText)
    expectDispatch(editReply)
  })

  it(caseTitle(cases.cancelled), async () => {
    const controller = new AbortController()
    const reason = new Error('external cancellation')
    send.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(Response.json({}))
    })
    await expect(handlePostComment({ ...video, text }, getClient, controller.signal)).rejects.toBe(
      reason,
    )
    expect(send).toHaveBeenCalledOnce()
  })
})
