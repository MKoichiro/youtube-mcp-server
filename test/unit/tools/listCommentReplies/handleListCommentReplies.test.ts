import { assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import {
  decodeCommentCursor,
  encodeCommentCursor,
} from '#src/tools/commentPagination/commentCursorCodec'
import { handleListCommentReplies } from '#src/tools/listCommentReplies/handleListCommentReplies'
import { handleListCommentThreads } from '#src/tools/listCommentThreads/handleListCommentThreads'
import { fetchCommentRepliesPage } from '#src/youtubeDataApi/comments/fetchCommentRepliesPage'
import { fetchCommentThreadsPage } from '#src/youtubeDataApi/comments/fetchCommentThreadsPage'
import type { PublicCommentReply } from '#src/youtubeDataApi/comments/parseCommentReplyRow'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListCommentRepliesSuite } from '#test/cases/unit/tools/listCommentReplies/handleListCommentReplies'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/comments/fetchCommentRepliesPage')
vi.mock('#src/youtubeDataApi/comments/fetchCommentThreadsPage')

const cases = handleListCommentRepliesSuite.cases
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const getClient = vi.fn<GetActiveChannelClient>()
const fetchReplies = vi.mocked(fetchCommentRepliesPage)
const fetchThreads = vi.mocked(fetchCommentThreadsPage)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const signal = new AbortController().signal
const viewerChannelId = 'UC' + 'v'.repeat(22)
const videoId = YTF.VIDEO_ID.DEFAULT
const parentCommentId = 'parent-1'
const settings = { parentCommentId, pageSize: 3 }
const saved = { ...settings, version: 1, tool: 'list-comment-replies', viewerChannelId } as const
const continuation = { cursor: encodeCommentCursor({ ...saved, pageToken: 'next' }) }
const attributes = {
  text: 'Reply text',
  textOriginal: null,
  imageUrl: null,
  publishedAt: null,
  updatedAt: null,
  likeCount: 0,
  viewerRating: 'none',
  authorDisplayName: null,
  authorChannelId: null,
  authorChannelUrl: null,
  videoChannelId: 'UC' + 'c'.repeat(22),
} as const
const reply = { ...attributes, commentId: 'reply-2' } satisfies PublicCommentReply
const emptyPage = { parentCommentId, replies: [], nextCursor: null }

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(
    success({ channelId: viewerChannelId, youtubeClient, confirmStillActive: confirm }),
  )
  fetchReplies.mockResolvedValue(success({ replies: [], nextPageToken: null }))
  fetchThreads.mockResolvedValue(success({ threads: [], nextPageToken: null }))
  confirm.mockResolvedValue(success(undefined))
})

describe('handleListCommentReplies', () => {
  it(caseTitle(cases.firstPage), async () => {
    const result = await handleListCommentReplies({ parentCommentId }, getClient, signal)
    expect(result).toStrictEqual(success(emptyPage))
    expect(getClient).toHaveBeenCalledExactlyOnceWith('readComments', signal)
    expect(fetchReplies).toHaveBeenCalledExactlyOnceWith(
      { parentCommentId, pageSize: 20 },
      youtubeClient,
      signal,
    )
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
    expect(getClient).toHaveBeenCalledBefore(fetchReplies)
    expect(fetchReplies).toHaveBeenCalledBefore(confirm)
  })

  it(caseTitle(cases.interleaved), async () => {
    const parent = {
      ...attributes,
      threadId: 'thread-2',
      parentCommentId,
      videoId,
      totalReplyCount: 2,
    }
    const threadsRequest = { kind: 'video', videoId, order: 'relevance', pageSize: 2 } as const
    const replies = [reply, { ...reply, commentId: 'reply-1', text: null }]
    fetchThreads.mockResolvedValueOnce(success({ threads: [parent], nextPageToken: 'threads-2' }))
    fetchReplies.mockResolvedValueOnce(success({ replies, nextPageToken: 'replies-2' }))
    fetchReplies.mockResolvedValueOnce(success({ replies: [], nextPageToken: 'replies-3' }))

    const firstThreads = await handleListCommentThreads(
      { video: videoId, order: 'relevance', pageSize: 2 },
      getClient,
      signal,
    )
    assert(firstThreads.ok && firstThreads.data.nextCursor !== null)
    const selectedParent = firstThreads.data.threads[0]
    assert(selectedParent !== undefined)
    const firstReplies = await handleListCommentReplies(
      { parentCommentId: selectedParent.parentCommentId, pageSize: 3 },
      getClient,
      signal,
    )
    assert(firstReplies.ok && firstReplies.data.nextCursor !== null)
    const threadsCursor = firstThreads.data.nextCursor
    const repliesCursor = firstReplies.data.nextCursor
    expect(firstReplies.data).toStrictEqual({ parentCommentId, replies, nextCursor: repliesCursor })
    expect(decodeCommentCursor(threadsCursor)).toStrictEqual({
      ...threadsRequest,
      version: 1,
      tool: 'list-comment-threads',
      viewerChannelId,
      pageToken: 'threads-2',
    })
    expect(decodeCommentCursor(repliesCursor)).toStrictEqual({ ...saved, pageToken: 'replies-2' })

    const wrongReplies = await handleListCommentReplies(
      { cursor: threadsCursor },
      getClient,
      signal,
    )
    const wrongThreads = await handleListCommentThreads(
      { cursor: repliesCursor },
      getClient,
      signal,
    )
    expect(expectFailureResult(wrongReplies).code).toBe(2010)
    expect(expectFailureResult(wrongThreads).code).toBe(2010)
    expect(getClient).toHaveBeenCalledTimes(2)
    expect(fetchThreads).toHaveBeenCalledOnce()
    expect(fetchReplies).toHaveBeenCalledOnce()
    expect(confirm).toHaveBeenCalledTimes(2)

    const lastThreads = await handleListCommentThreads({ cursor: threadsCursor }, getClient, signal)
    expect(lastThreads).toStrictEqual(success({ threads: [], nextCursor: null }))
    const middle = await handleListCommentReplies({ cursor: repliesCursor }, getClient, signal)
    assert(middle.ok && middle.data.nextCursor !== null)
    expect(middle.data.parentCommentId).toBe(parentCommentId)
    expect(middle.data.replies).toStrictEqual([])
    expect(decodeCommentCursor(middle.data.nextCursor)).toStrictEqual({
      ...saved,
      pageToken: 'replies-3',
    })
    const lastReplies = await handleListCommentReplies(
      { cursor: middle.data.nextCursor },
      getClient,
      signal,
    )
    expect(lastReplies).toStrictEqual(success(emptyPage))
    expect(getClient.mock.calls).toStrictEqual(
      Array.from({ length: 5 }, () => ['readComments', signal]),
    )
    expect(confirm).toHaveBeenCalledTimes(5)
    expect(fetchThreads.mock.calls).toStrictEqual([
      [threadsRequest, youtubeClient, signal],
      [{ ...threadsRequest, pageToken: 'threads-2' }, youtubeClient, signal],
    ])
    expect(fetchReplies.mock.calls).toStrictEqual([
      [settings, youtubeClient, signal],
      [{ ...settings, pageToken: 'replies-2' }, youtubeClient, signal],
      [{ ...settings, pageToken: 'replies-3' }, youtubeClient, signal],
    ])
  })

  it(caseTitle(cases.malformedCursor), async () => {
    const result = await handleListCommentReplies({ cursor: '!' }, getClient, signal)
    expect(expectFailureResult(result).code).toBe(2010)
    expect(getClient).not.toHaveBeenCalled()
    expect(fetchReplies).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.viewerChanged), async () => {
    getClient.mockResolvedValueOnce(
      success({ channelId: 'different-viewer', youtubeClient, confirmStillActive: confirm }),
    )
    const result = await handleListCommentReplies(continuation, getClient, signal)
    expect(expectFailureResult(result).code).toBe(2010)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('readComments', signal)
    expect(fetchReplies).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.authorizationFailure, { first: { parentCommentId }, continued: continuation }),
  )('$name', async ({ data }) => {
    const problem = failure(EN.AUTH_COMMENT_READ_SCOPE_NOT_GRANTED)
    getClient.mockResolvedValueOnce(problem)
    expect(await handleListCommentReplies(data, getClient, signal)).toBe(problem)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('readComments', signal)
    expect(fetchReplies).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.pageFailure, {
      unavailable: failure(EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, {
        params: { target: 'parent comment' },
      }),
      invalid: failure(EN.YOUTUBE_RESPONSE_INVALID),
    }),
  )('$name', async ({ data }) => {
    fetchReplies.mockResolvedValueOnce(data)
    expect(await handleListCommentReplies(continuation, getClient, signal)).toBe(data)
    expect(fetchReplies).toHaveBeenCalledExactlyOnceWith(
      { ...settings, pageToken: 'next' },
      youtubeClient,
      signal,
    )
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.confirmationFailure), async () => {
    const problem = failure(EN.AUTH_REGISTRATION_CHANGED)
    fetchReplies.mockResolvedValueOnce(success({ replies: [reply], nextPageToken: 'more' }))
    confirm.mockResolvedValueOnce(problem)
    expect(await handleListCommentReplies(continuation, getClient, signal)).toBe(problem)
    expect(fetchReplies).toHaveBeenCalledBefore(confirm)
  })

  it(caseTitle(cases.cancelBeforeStart), async () => {
    const reason = new Error('Request cancelled')
    await expect(
      handleListCommentReplies({ parentCommentId }, getClient, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(getClient).not.toHaveBeenCalled()
    expect(fetchReplies).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelDuring, {
      authorize: { operation: getClient, calls: [1, 0, 0] },
      fetch: { operation: fetchReplies, calls: [1, 1, 0] },
      confirm: { operation: confirm, calls: [1, 1, 1] },
    }),
  )('$name', async ({ data: { operation, calls } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    operation.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(failure(EN.YOUTUBE_NETWORK_ERROR))
    })
    await expect(handleListCommentReplies(continuation, getClient, controller.signal)).rejects.toBe(
      reason,
    )
    expect([getClient, fetchReplies, confirm].map((mock) => mock.mock.calls.length)).toEqual(calls)
  })
})
