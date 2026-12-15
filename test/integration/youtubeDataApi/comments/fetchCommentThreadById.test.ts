import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchCommentThreadById } from '#src/youtubeDataApi/comments/fetchCommentThreadById'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchCommentThreadByIdSuite } from '#test/cases/integration/youtubeDataApi/comments/fetchCommentThreadById'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure, expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchCommentThreadByIdSuite.cases
const threadId = 'thread-2'
const parentCommentId = 'parent-1'
const videoId = YTF.VIDEO_ID.DEFAULT
const authorChannelId = 'UC' + 'a'.repeat(22)
const imageUrl = 'https://example.com/photo'
const parent = { id: parentCommentId, snippet: {} }
const snippet = { videoId, topLevelComment: parent }
const thread = { id: threadId, snippet }

/**
 * Performs one thread lookup against the loopback server and checks the complete SDK request.
 *
 * @param body - JSON value sent by the server.
 * @param status - HTTP status, defaulting to 200.
 * @returns A promise resolving to the result of the lookup after checking the request.
 */
const lookup = async (body: unknown, status = 200) => {
  const headers: (string | undefined)[] = []
  const server = await createYoutubeHttpServer((incoming, response) => {
    headers.push(incoming.headers.authorization)
    if (status === 307) {
      response.setHeader('location', '/redirect-target')
    }
    response.writeHead(status).end(JSON.stringify(body))
  })
  onTestFinished(server.close)
  const auth = new OAuth2Client({
    credentials: { access_token: 'test-access-token' },
    useAuthRequestParameters: false,
  })
  const client = youtube({ version: 'v3', auth, rootUrl: server.rootUrl })
  const result = await fetchCommentThreadById(threadId, client, new AbortController().signal)
  expect(headers).toStrictEqual(['Bearer test-access-token'])
  expect(server.requests).toHaveLength(1)
  const request = server.requests[0]
  expect(request?.method).toBe('GET')
  expect(request?.url.pathname).toBe('/youtube/v3/commentThreads')
  expect(Object.fromEntries(request?.url.searchParams ?? [])).toStrictEqual({
    id: threadId,
    part: 'snippet',
    fields:
      'items(id,snippet(videoId,canReply,topLevelComment(id,snippet(authorChannelId/value,imageUrl))))',
  })
  return result
}

describe('fetchCommentThreadById', () => {
  it(caseTitle(cases.held), async () => {
    const topLevelComment = {
      id: parentCommentId,
      snippet: {
        authorChannelId: { value: authorChannelId },
        imageUrl,
        moderationStatus: 'heldForReview',
        textOriginal: 'private body',
      },
    }
    const result = await lookup({
      items: [{ id: threadId, snippet: { videoId, canReply: false, topLevelComment } }],
    })
    expect(result).toStrictEqual(
      success({ threadId, videoId, parentCommentId, canReply: false, authorChannelId, imageUrl }),
    )
  })

  it.each(
    caseRows(cases.optional, {
      absent: snippet,
      nullable: {
        videoId,
        canReply: null,
        topLevelComment: {
          id: parentCommentId,
          snippet: { authorChannelId: null, imageUrl: null },
        },
      },
    }),
  )('$name', async ({ data }) => {
    const result = await lookup({ items: [{ id: threadId, snippet: data }] })
    expect(result).toStrictEqual(
      success({
        threadId,
        videoId,
        parentCommentId,
        canReply: null,
        authorChannelId: null,
        imageUrl: null,
      }),
    )
  })

  it.each(
    caseRows(cases.unavailable, {
      empty: { status: 200, body: { items: [] } },
      missing: { status: 404, body: { error: { errors: [{ reason: 'commentThreadNotFound' }] } } },
    }),
  )('$name', async ({ data: { body, status } }) => {
    expectAuthFailure(await lookup(body, status), EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, 3014, {
      target: 'comment thread',
    })
  })

  it.each(
    caseRows(cases.invalid, {
      missingItems: {},
      multiple: { items: [thread, thread] },
      otherId: { items: [{ ...thread, id: 'another-thread' }] },
      missingId: { items: [{ snippet }] },
      invalidVideo: { items: [{ id: threadId, snippet: { ...snippet, videoId: 'bad' } }] },
      missingParent: { items: [{ id: threadId, snippet: { videoId } }] },
      missingParentId: {
        items: [{ id: threadId, snippet: { videoId, topLevelComment: { snippet: {} } } }],
      },
      invalidPermission: { items: [{ id: threadId, snippet: { ...snippet, canReply: 'false' } }] },
    }),
  )('$name', async ({ data }) => {
    const result = await lookup(data)
    expect(expectFailureResult(result)).toMatchObject({
      name: EN.YOUTUBE_RESPONSE_INVALID,
      code: 3006,
    })
    expect(result).not.toHaveProperty('data')
  })

  it.each(
    caseRows(cases.http, {
      otherTarget: { status: 404, reason: 'channelNotFound' },
      oauth: { status: 401, reason: 'keyInvalid' },
    }),
  )('$name', async ({ data: { status, reason } }) => {
    const result = await lookup({ error: { errors: [{ reason }] } }, status)
    expectAuthFailure(result, EN.YOUTUBE_HTTP_ERROR, 3003, { httpStatus: status })
  })

  it(caseTitle(cases.redirect), async () => {
    expectAuthFailure(await lookup({}, 307), EN.YOUTUBE_NETWORK_ERROR, 3002)
  })
})
