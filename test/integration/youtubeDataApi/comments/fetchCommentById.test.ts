import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchCommentById } from '#src/youtubeDataApi/comments/fetchCommentById'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchCommentByIdSuite } from '#test/cases/integration/youtubeDataApi/comments/fetchCommentById'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure, expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchCommentByIdSuite.cases
const commentId = 'reply-3'
const parentId = 'parent-1'
const authorChannelId = 'UC' + 'a'.repeat(22)
const imageUrl = 'https://example.com/photo'
const reply = { id: commentId, snippet: { parentId } }

/**
 * Performs one comment lookup against the loopback server and checks the complete SDK request.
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
  const result = await fetchCommentById(commentId, client, new AbortController().signal)
  expect(headers).toStrictEqual(['Bearer test-access-token'])
  expect(server.requests).toHaveLength(1)
  const request = server.requests[0]
  expect(request?.method).toBe('GET')
  expect(request?.url.pathname).toBe('/youtube/v3/comments')
  expect(Object.fromEntries(request?.url.searchParams ?? [])).toStrictEqual({
    id: commentId,
    part: 'snippet',
    fields: 'items(id,snippet(parentId,authorChannelId/value,imageUrl))',
  })
  return result
}

describe('fetchCommentById', () => {
  it(caseTitle(cases.held), async () => {
    const snippet = {
      parentId,
      authorChannelId: { value: authorChannelId },
      imageUrl,
      moderationStatus: 'heldForReview',
      textOriginal: 'private body',
    }
    const result = await lookup({ items: [{ id: commentId, snippet }] })
    expect(result).toStrictEqual(success({ commentId, parentId, authorChannelId, imageUrl }))
  })

  it.each(
    caseRows(cases.optional, {
      absent: {},
      nullable: { parentId: null, authorChannelId: { value: null }, imageUrl: null },
      missingAuthor: { authorChannelId: {} },
    }),
  )('$name', async ({ data: snippet }) => {
    const result = await lookup({ items: [{ id: commentId, snippet }] })
    expect(result).toStrictEqual(
      success({ commentId, parentId: null, authorChannelId: null, imageUrl: null }),
    )
  })

  it.each(
    caseRows(cases.unavailable, {
      empty: { status: 200, body: { items: [] } },
      missing: { status: 404, body: { error: { errors: [{ reason: 'commentNotFound' }] } } },
    }),
  )('$name', async ({ data: { body, status } }) => {
    expectAuthFailure(await lookup(body, status), EN.YOUTUBE_COMMENT_TARGET_UNAVAILABLE, 3014, {
      target: 'reply',
    })
  })

  it.each(
    caseRows(cases.invalid, {
      missingItems: {},
      multiple: { items: [reply, reply] },
      otherId: { items: [{ ...reply, id: 'another-reply' }] },
      missingSnippet: { items: [{ id: commentId }] },
      invalidParent: { items: [{ id: commentId, snippet: { parentId: 42 } }] },
      multipleParents: { items: [{ id: commentId, snippet: { parentId: 'first,second' } }] },
      invalidAuthor: {
        items: [{ id: commentId, snippet: { parentId, authorChannelId: { value: 'invalid' } } }],
      },
      invalidAttachment: { items: [{ id: commentId, snippet: { parentId, imageUrl: false } }] },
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
      otherTarget: { status: 404, reason: 'commentThreadNotFound' },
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
