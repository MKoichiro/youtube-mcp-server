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
import { handleListCommentThreads } from '#src/tools/listCommentThreads/handleListCommentThreads'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import { fetchCommentThreadsPage } from '#src/youtubeDataApi/comments/fetchCommentThreadsPage'
import type { PublicCommentThread } from '#src/youtubeDataApi/comments/parseCommentThreadRow'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListCommentThreadsSuite } from '#test/cases/unit/tools/listCommentThreads/handleListCommentThreads'
import { YTF } from '#test/fixtures/youtube'
import { expectFailureResult } from '#test/helpers/resultAssertions'

vi.mock('#src/youtubeDataApi/channels/fetchChannelIdForHandle')
vi.mock('#src/youtubeDataApi/comments/fetchCommentThreadsPage')

const cases = handleListCommentThreadsSuite.cases
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const getClient = vi.fn<GetActiveChannelClient>()
const lookup = vi.mocked(fetchChannelIdForHandle)
const fetchPage = vi.mocked(fetchCommentThreadsPage)
const confirm = vi.fn<ActiveChannelClient['confirmStillActive']>()
const signal = new AbortController().signal
const viewerChannelId = 'UC' + 'v'.repeat(22)
const channelId = 'UC' + 'c'.repeat(22)
const videoId = YTF.VIDEO_ID.DEFAULT
const handle = '@日本語'
const settings = { kind: 'channel', channelId, order: 'time', pageSize: 3 } as const
const saved = { version: 1, tool: 'list-comment-threads', viewerChannelId } as const
const row = {
  threadId: 'thread-1',
  parentCommentId: 'parent-1',
  videoId,
  videoChannelId: channelId,
  totalReplyCount: 2,
  text: 'Public comment',
  textOriginal: null,
  publishedAt: null,
  updatedAt: null,
  imageUrl: null,
  likeCount: 0,
  viewerRating: 'none',
  authorDisplayName: null,
  authorChannelId: null,
  authorChannelUrl: null,
} satisfies PublicCommentThread

beforeEach(() => {
  vi.resetAllMocks()
  getClient.mockResolvedValue(
    success({ channelId: viewerChannelId, youtubeClient, confirmStillActive: confirm }),
  )
  lookup.mockResolvedValue(success(channelId))
  fetchPage.mockResolvedValue(success({ threads: [], nextPageToken: null }))
  confirm.mockResolvedValue(success(undefined))
})

describe('handleListCommentThreads', () => {
  it(caseTitle(cases.video), async () => {
    const threads = [row, { ...row, threadId: 'thread-2', parentCommentId: 'parent-2', text: null }]
    fetchPage.mockResolvedValueOnce(success({ threads, nextPageToken: 'more' }))
    const request = { kind: 'video', videoId, order: 'relevance', pageSize: 20 } as const
    const first = await handleListCommentThreads(
      { video: `https://youtu.be/${videoId}`, order: 'relevance' },
      getClient,
      signal,
    )
    assert(first.ok && first.data.nextCursor !== null)
    expect(first.data.threads).toStrictEqual(threads)
    expect(decodeCommentCursor(first.data.nextCursor)).toStrictEqual({
      ...saved,
      ...request,
      pageToken: 'more',
    })
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(request, youtubeClient, signal)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('readComments', signal)
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
    expect(getClient).toHaveBeenCalledBefore(fetchPage)
    expect(fetchPage).toHaveBeenCalledBefore(confirm)

    const last = await handleListCommentThreads(
      { cursor: first.data.nextCursor },
      getClient,
      signal,
    )
    expect(last).toStrictEqual(success({ threads: [], nextCursor: null }))
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenNthCalledWith(
      2,
      { ...request, pageToken: 'more' },
      youtubeClient,
      signal,
    )
    expect(getClient).toHaveBeenCalledTimes(2)
    expect(confirm).toHaveBeenCalledTimes(2)
  })

  it(caseTitle(cases.channel), async () => {
    const result = await handleListCommentThreads({ channel: channelId }, getClient, signal)
    expect(result).toStrictEqual(success({ threads: [], nextCursor: null }))
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).toHaveBeenCalledExactlyOnceWith(
      { ...settings, pageSize: 20 },
      youtubeClient,
      signal,
    )
    expect(getClient).toHaveBeenCalledExactlyOnceWith('readComments', signal)
    expect(confirm).toHaveBeenCalledExactlyOnceWith()
  })

  it(caseTitle(cases.handlePages), async () => {
    fetchPage.mockResolvedValueOnce(success({ threads: [], nextPageToken: ' +/次=\n' }))
    fetchPage.mockResolvedValueOnce(success({ threads: [row], nextPageToken: 'page-3' }))
    const first = await handleListCommentThreads(
      { channel: `https://youtube.com/${handle}/videos`, pageSize: 3 },
      getClient,
      signal,
    )
    assert(first.ok && first.data.nextCursor !== null)
    expect(first.data.threads).toStrictEqual([])
    expect(decodeCommentCursor(first.data.nextCursor)).toStrictEqual({
      ...saved,
      ...settings,
      pageToken: ' +/次=\n',
    })
    const second = await handleListCommentThreads(
      { cursor: first.data.nextCursor },
      getClient,
      signal,
    )
    assert(second.ok && second.data.nextCursor !== null)
    expect(second.data.threads).toStrictEqual([row])
    const last = await handleListCommentThreads(
      { cursor: second.data.nextCursor },
      getClient,
      signal,
    )
    expect(last).toStrictEqual(success({ threads: [], nextCursor: null }))
    expect(getClient.mock.calls).toStrictEqual(
      Array.from({ length: 3 }, () => ['readComments', signal]),
    )
    expect(lookup).toHaveBeenCalledExactlyOnceWith(handle, youtubeClient, 'oauth', signal)
    expect(getClient).toHaveBeenCalledBefore(lookup)
    expect(lookup).toHaveBeenCalledBefore(fetchPage)
    expect(fetchPage.mock.calls).toStrictEqual([
      [settings, youtubeClient, signal],
      [{ ...settings, pageToken: ' +/次=\n' }, youtubeClient, signal],
      [{ ...settings, pageToken: 'page-3' }, youtubeClient, signal],
    ])
    expect(confirm).toHaveBeenCalledTimes(3)
  })

  it.each(
    caseRows(cases.invalidInput, {
      video: { input: { video: '!' }, code: 2001 },
      channel: { input: { channel: 'Channel display name' }, code: 2009 },
      malformed: { input: { cursor: '!' }, code: 2010 },
      replies: {
        input: {
          cursor: encodeCommentCursor({
            ...saved,
            tool: 'list-comment-replies',
            parentCommentId: 'parent',
            pageSize: 3,
            pageToken: 'next',
          }),
        },
        code: 2010,
      },
    }),
  )('$name', async ({ data: { input, code } }) => {
    expect(expectFailureResult(await handleListCommentThreads(input, getClient, signal)).code).toBe(
      code,
    )
    expect(getClient).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.viewerChanged), async () => {
    const cursor = encodeCommentCursor({
      ...saved,
      ...settings,
      viewerChannelId: channelId,
      pageToken: 'next',
    })
    const result = await handleListCommentThreads({ cursor }, getClient, signal)
    expect(expectFailureResult(result).code).toBe(2010)
    expect(getClient).toHaveBeenCalledExactlyOnceWith('readComments', signal)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.authorizationFailure), async () => {
    const problem = failure(EN.AUTH_COMMENT_READ_SCOPE_NOT_GRANTED)
    getClient.mockResolvedValueOnce(problem)
    expect(await handleListCommentThreads({ channel: handle }, getClient, signal)).toBe(problem)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.lookupFailure), async () => {
    const problem = failure(EN.PUBLIC_CHANNEL_UNAVAILABLE, {
      params: { reason: 'Channel not found. Check the channel ID, handle, or URL' },
    })
    lookup.mockResolvedValueOnce(problem)
    expect(await handleListCommentThreads({ channel: handle }, getClient, signal)).toBe(problem)
    expect(lookup).toHaveBeenCalledExactlyOnceWith(handle, youtubeClient, 'oauth', signal)
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pageFailure), async () => {
    const problem = failure(EN.YOUTUBE_COMMENTS_DISABLED)
    fetchPage.mockResolvedValueOnce(problem)
    expect(await handleListCommentThreads({ video: videoId }, getClient, signal)).toBe(problem)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).toHaveBeenCalledOnce()
    expect(confirm).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.confirmationFailure), async () => {
    const problem = failure(EN.AUTH_REGISTRATION_CHANGED)
    fetchPage.mockResolvedValueOnce(success({ threads: [row], nextPageToken: 'more' }))
    confirm.mockResolvedValueOnce(problem)
    expect(await handleListCommentThreads({ video: videoId }, getClient, signal)).toBe(problem)
    expect(fetchPage).toHaveBeenCalledBefore(confirm)
  })

  it(caseTitle(cases.cancelBeforeStart), async () => {
    const reason = new Error('Request cancelled')
    await expect(
      handleListCommentThreads({ channel: handle }, getClient, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(getClient).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
    expect(confirm).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.cancelDuring, {
      authorize: { operation: getClient, calls: [1, 0, 0, 0] },
      lookup: { operation: lookup, calls: [1, 1, 0, 0] },
      fetch: { operation: fetchPage, calls: [1, 1, 1, 0] },
      confirm: { operation: confirm, calls: [1, 1, 1, 1] },
    }),
  )('$name', async ({ data: { operation, calls } }) => {
    const controller = new AbortController()
    const reason = new Error('Request cancelled')
    operation.mockImplementationOnce(() => {
      controller.abort(reason)
      return Promise.resolve(failure(EN.YOUTUBE_NETWORK_ERROR))
    })
    await expect(
      handleListCommentThreads({ channel: handle }, getClient, controller.signal),
    ).rejects.toBe(reason)
    expect([getClient, lookup, fetchPage, confirm].map((mock) => mock.mock.calls.length)).toEqual(
      calls,
    )
  })
})
