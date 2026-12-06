import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchCommentRepliesPage } from '#src/youtubeDataApi/comments/fetchCommentRepliesPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchCommentRepliesPageSuite } from '#test/cases/integration/youtubeDataApi/comments/fetchCommentRepliesPage'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure } from '#test/helpers/resultAssertions'

const cases = fetchCommentRepliesPageSuite.cases
const parentCommentId = 'parent-7'
const token = ' +/次='
const first = { parentCommentId, pageSize: 3 }
const next = { ...first, pageToken: token }
const held = { snippet: { moderationStatus: 'heldForReview', textDisplay: 'Held reply' } }
const published = { id: 'reply-5', snippet: { parentId: parentCommentId, textDisplay: 'Answer' } }
const endpoint = '/youtube/v3/comments'
const fields =
  'nextPageToken,items(id,snippet(parentId,moderationStatus,textDisplay,textOriginal,imageUrl,' +
  'publishedAt,updatedAt,likeCount,viewerRating,authorDisplayName,authorChannelId/value,authorChannelUrl,channelId))'

/**
 * Connects the OAuth YouTube client to the local server for this test.
 *
 * @param handler - Supplies a response for each recorded SDK request.
 * @returns The SDK client and the server, which closes after the test.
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

describe('fetchCommentRepliesPage', () => {
  it(caseTitle(cases.pages), async () => {
    const headers: (string | undefined)[] = []
    const { client, server } = await startFixture((incoming, response) => {
      headers.push(incoming.headers.authorization)
      const body =
        headers.length === 1
          ? { items: [held], nextPageToken: token }
          : { items: [held, published] }
      response.end(JSON.stringify(body))
    })
    const signal = new AbortController().signal
    expect(await fetchCommentRepliesPage(first, client, signal)).toStrictEqual(
      success({ replies: [], nextPageToken: token }),
    )
    expect(server.requests).toHaveLength(1)
    expect(await fetchCommentRepliesPage(next, client, signal)).toMatchObject({
      ok: true,
      data: { replies: [{ commentId: 'reply-5', text: 'Answer' }], nextPageToken: null },
    })
    expect(headers).toStrictEqual(['Bearer test-access-token', 'Bearer test-access-token'])
    expect(server.requests).toHaveLength(2)
    for (const [index, { method, url }] of server.requests.entries()) {
      expect(method).toBe('GET')
      expect(url.pathname).toBe(endpoint)
      expect(Object.fromEntries(url.searchParams)).toStrictEqual({
        parentId: parentCommentId,
        part: 'snippet',
        textFormat: 'plainText',
        maxResults: String(first.pageSize),
        fields,
        ...(index === 1 ? { pageToken: token } : {}),
      })
    }
  })

  it.each(
    caseRows(cases.rejection, {
      missingParent: {
        request: first,
        status: 404,
        reason: 'commentNotFound',
        name: EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE,
        code: 3014,
        params: { target: 'parent comment' },
      },
      firstPage: {
        request: first,
        status: 400,
        reason: 'invalidPageToken',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
        params: { httpStatus: 400 },
      },
      continuation: {
        request: next,
        status: 400,
        reason: 'invalidPageToken',
        name: EN.INPUT_INVALID_COMMENT_CURSOR,
        code: 2010,
        params: {},
      },
      unauthorized: {
        request: first,
        status: 401,
        reason: 'keyInvalid',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
        params: { httpStatus: 401 },
      },
    }),
  )('$name', async ({ data: { request, status, reason, name, code, params } }) => {
    const { client, server } = await startFixture((_incoming, response) => {
      response.writeHead(status).end(JSON.stringify({ error: { errors: [{ reason }] } }))
    })
    const result = await fetchCommentRepliesPage(request, client, new AbortController().signal)
    expectAuthFailure(result, name, code, params)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.wrongParent), async () => {
    const { client, server } = await startFixture((_incoming, response) => {
      const wrong = { id: 'reply-8', snippet: { parentId: 'other-parent' } }
      response.end(JSON.stringify({ items: [published, wrong], nextPageToken: token }))
    })
    const result = await fetchCommentRepliesPage(first, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_RESPONSE_INVALID, 3006)
    expect(result).not.toHaveProperty('data')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.disconnected), async () => {
    const { client, server } = await startFixture((incoming) => incoming.socket.destroy())
    const result = await fetchCommentRepliesPage(next, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(result).not.toHaveProperty('data')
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
    const result = await fetchCommentRepliesPage(first, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests.map(({ url }) => url.pathname)).toStrictEqual([endpoint])
  })

  it(caseTitle(cases.beforeAbort), async () => {
    const { client, server } = await startFixture((_incoming, response) => response.end())
    const reason = new Error('cancelled before listing')
    await expect(fetchCommentRepliesPage(first, client, AbortSignal.abort(reason))).rejects.toBe(
      reason,
    )
    expect(server.requests).toHaveLength(0)
  })

  it(caseTitle(cases.duringAbort), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during listing')
    const { client, server } = await startFixture((_incoming, response) => {
      controller.abort(reason)
      response.end(JSON.stringify({ items: [published] }))
    })
    await expect(fetchCommentRepliesPage(next, client, controller.signal)).rejects.toBe(reason)
    expect(server.requests).toHaveLength(1)
  })
})
