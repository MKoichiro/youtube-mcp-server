import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchCommentThreadsPage } from '#src/youtubeDataApi/comments/fetchCommentThreadsPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchCommentThreadsPageSuite } from '#test/cases/integration/youtubeDataApi/comments/fetchCommentThreadsPage'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = fetchCommentThreadsPageSuite.cases
const videoId = YTF.VIDEO_ID.DEFAULT
const channelId = 'UC' + 'a'.repeat(22)
const video = { kind: 'video', videoId, order: 'relevance', pageSize: 4 } as const
const channel = { kind: 'channel', channelId, order: 'time', pageSize: 2 } as const
const token = ' +/次='
const endpoint = '/youtube/v3/commentThreads'
const fields =
  'nextPageToken,items(id,snippet(videoId,channelId,totalReplyCount,topLevelComment(id,snippet(' +
  'moderationStatus,textDisplay,textOriginal,imageUrl,publishedAt,updatedAt,likeCount,viewerRating,' +
  'authorDisplayName,authorChannelId/value,authorChannelUrl,channelId))))'
const published = {
  id: 'thread-7',
  snippet: {
    channelId,
    videoId,
    totalReplyCount: 2,
    topLevelComment: { id: 'parent-5', snippet: { textDisplay: 'A question' } },
  },
}
const held = { snippet: { topLevelComment: { snippet: { moderationStatus: 'heldForReview' } } } }

/**
 * Use the real OAuth and YouTube clients with a local endpoint for one test.
 *
 * @param handler - Listener supplying responses to the recorded SDK requests.
 * @returns The SDK client and the listening server, closed after the test.
 */
const startFixture = async (handler: RequestListener) => {
  const server = await createYoutubeHttpServer(handler)
  onTestFinished(server.close)
  const auth = new OAuth2Client({
    credentials: { access_token: 'test-access-token' },
    useAuthRequestParameters: false,
  })
  return { server, client: youtube({ version: 'v3', auth, rootUrl: server.rootUrl }) }
}

describe('fetchCommentThreadsPage', () => {
  it.each(
    caseRows(cases.pages, {
      video: { request: video, filter: { videoId }, order: 'relevance' },
      channel: {
        request: channel,
        filter: { allThreadsRelatedToChannelId: channelId },
        order: 'time',
      },
    }),
  )('$name', async ({ data: { request, filter, order } }) => {
    const headers: (string | undefined)[] = []
    const { client, server } = await startFixture((incoming, response) => {
      headers.push(incoming.headers.authorization)
      const body =
        headers.length === 1 ? { items: [held], nextPageToken: token } : { items: [published] }
      response.end(JSON.stringify(body))
    })
    const signal = new AbortController().signal
    expect(await fetchCommentThreadsPage(request, client, signal)).toStrictEqual(
      success({ threads: [], nextPageToken: token }),
    )
    expect(server.requests).toHaveLength(1)
    const last = await fetchCommentThreadsPage({ ...request, pageToken: token }, client, signal)
    expect(last).toMatchObject({
      ok: true,
      data: {
        threads: [
          {
            threadId: 'thread-7',
            parentCommentId: 'parent-5',
            videoId,
            videoChannelId: channelId,
            totalReplyCount: 2,
            text: 'A question',
          },
        ],
        nextPageToken: null,
      },
    })
    expect(headers).toStrictEqual(['Bearer test-access-token', 'Bearer test-access-token'])
    expect(server.requests).toHaveLength(2)
    for (const [index, { method, url }] of server.requests.entries()) {
      expect(method).toBe('GET')
      expect(url.pathname).toBe(endpoint)
      expect(Object.fromEntries(url.searchParams)).toStrictEqual({
        ...filter,
        part: 'snippet',
        textFormat: 'plainText',
        moderationStatus: 'published',
        order,
        maxResults: String(request.pageSize),
        fields,
        ...(index === 1 ? { pageToken: token } : {}),
      })
    }
  })

  it.each(
    caseRows(cases.rejection, {
      disabled: {
        request: video,
        status: 403,
        reason: 'commentsDisabled',
        name: EN.YOUTUBE_COMMENTS_DISABLED,
        code: 3013,
        params: {},
      },
      videoMissing: {
        request: video,
        status: 404,
        reason: 'videoNotFound',
        name: EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE,
        code: 3014,
        params: { target: 'video' },
      },
      channelMissing: {
        request: channel,
        status: 404,
        reason: 'channelNotFound',
        name: EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE,
        code: 3014,
        params: { target: 'channel' },
      },
      first: {
        request: video,
        status: 400,
        reason: 'invalidPageToken',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
        params: { httpStatus: 400 },
      },
      continuation: {
        request: { ...channel, pageToken: token },
        status: 400,
        reason: 'invalidPageToken',
        name: EN.INPUT_INVALID_COMMENT_CURSOR,
        code: 2010,
        params: {},
      },
      unauthorized: {
        request: channel,
        status: 401,
        reason: 'keyInvalid',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
        params: { httpStatus: 401 },
      },
    }),
  )('$name', async ({ data: { request, status, reason, name, code, params } }) => {
    const { client, server } = await startFixture((_incoming, response) => {
      response
        .writeHead(status)
        .end(JSON.stringify({ error: { message: 'upstream message', errors: [{ reason }] } }))
    })
    const result = await fetchCommentThreadsPage(request, client, new AbortController().signal)
    const error = expectAuthFailure(result, name, code, params)
    expect(error.message).not.toContain('upstream message')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.wrongVideo), async () => {
    const { client, server } = await startFixture((_incoming, response) => {
      const wrong = {
        id: 'thread-8',
        snippet: { ...published.snippet, videoId: YTF.VIDEO_ID.MISSING },
      }
      response.end(JSON.stringify({ items: [published, wrong], nextPageToken: token }))
    })
    const result = await fetchCommentThreadsPage(video, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_RESPONSE_INVALID, 3006)
    expect(result).not.toHaveProperty('data')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.invalidJson), async () => {
    const { client, server } = await startFixture((_incoming, response) => response.end('{'))
    const result = await fetchCommentThreadsPage(channel, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_BODY_ERROR, 3004)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.redirect), async () => {
    const { client, server } = await startFixture((incoming, response) => {
      if (incoming.url === '/redirect-target') {
        response.end(JSON.stringify({ items: [] }))
        return
      }
      response.writeHead(307, { location: '/redirect-target' }).end()
    })
    const result = await fetchCommentThreadsPage(channel, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests.map(({ url }) => url.pathname)).toStrictEqual([endpoint])
  })

  it(caseTitle(cases.beforeAbort), async () => {
    const { client, server } = await startFixture((_incoming, response) => response.end())
    const reason = new Error('cancelled before listing')
    await expect(fetchCommentThreadsPage(video, client, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(server.requests).toHaveLength(0)
  })

  it(caseTitle(cases.duringAbort), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during listing')
    const { client, server } = await startFixture((_incoming, response) => {
      controller.abort(reason)
      response.end(JSON.stringify({ items: [] }))
    })
    await expect(fetchCommentThreadsPage(video, client, controller.signal)).rejects.toBe(reason)
    expect(server.requests).toHaveLength(1)
  })
})
