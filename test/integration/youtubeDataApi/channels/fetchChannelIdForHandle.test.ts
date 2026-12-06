import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { OAuth2Client } from 'google-auth-library'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchChannelIdForHandleSuite } from '#test/cases/integration/youtubeDataApi/channels/fetchChannelIdForHandle'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure, expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchChannelIdForHandleSuite.cases
const handle = '@日本語'
const channelId = 'UC' + 'a'.repeat(22)
const item = { id: channelId }
const oauth = new OAuth2Client({
  credentials: { access_token: 'selected-channel-token' },
  useAuthRequestParameters: false,
})

/**
 * Connect the client to a fresh loopback server for one test.
 *
 * @param handler - Listener that supplies the upstream response.
 * @param auth - OAuth client or API key for the lookup. Defaults to the fixture API key.
 * @returns The recorded requests and the SDK client pointed at this server.
 * @throws Rejects if the server cannot listen.
 */
const startFixture = async (
  handler: RequestListener,
  auth: string | OAuth2Client = YTF.API_KEY.DUMMY,
) => {
  const server = await createYoutubeHttpServer(handler)
  onTestFinished(server.close)
  const client = youtube({ version: 'v3', auth, rootUrl: server.rootUrl })
  return { server, client }
}

describe('fetchChannelIdForHandle', () => {
  it(caseTitle(cases.request), async () => {
    let authorization: string | undefined
    const { server, client } = await startFixture((request, response) => {
      authorization = request.headers.authorization
      response.end(JSON.stringify({ items: [item], pageInfo: { totalResults: 1 } }))
    })

    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )

    expect(result).toStrictEqual(success(channelId))
    expect(server.requests).toHaveLength(1)
    const request = server.requests[0]!
    expect(request.method).toBe('GET')
    expect(request.url.pathname).toBe('/youtube/v3/channels')
    expect(request.url.searchParams.size).toBe(5)
    expect(Object.fromEntries(request.url.searchParams)).toStrictEqual({
      key: YTF.API_KEY.DUMMY,
      forHandle: handle,
      part: 'id',
      maxResults: '2',
      fields: 'items/id,nextPageToken,prevPageToken,pageInfo/totalResults',
    })
    expect(authorization).toBeUndefined()
  })

  it(caseTitle(cases.oauthRequest), async () => {
    let authorization: string | undefined
    const { server, client } = await startFixture((request, response) => {
      authorization = request.headers.authorization
      response.end(JSON.stringify({ items: [item], pageInfo: { totalResults: 1 } }))
    }, oauth)

    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'oauth',
      new AbortController().signal,
    )

    expect(result).toStrictEqual(success(channelId))
    expect(server.requests).toHaveLength(1)
    const request = server.requests[0]!
    expect(request.method).toBe('GET')
    expect(request.url.pathname).toBe('/youtube/v3/channels')
    expect(Object.fromEntries(request.url.searchParams)).toStrictEqual({
      forHandle: handle,
      part: 'id',
      maxResults: '2',
      fields: 'items/id,nextPageToken,prevPageToken,pageInfo/totalResults',
    })
    expect(authorization).toBe('Bearer selected-channel-token')
  })

  it(caseTitle(cases.oauthUnauthorized), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(401)
      response.end(JSON.stringify({ error: { errors: [] } }))
    }, oauth)
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'oauth',
      new AbortController().signal,
    )
    const error = expectAuthFailure(result, EN.YOUTUBE_HTTP_ERROR, 3003, { httpStatus: 401 })
    expect(error.message).toBe('YouTube API returned HTTP 401.')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.oauthNoMatch), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(JSON.stringify({ items: [], pageInfo: { totalResults: 0 } }))
    }, oauth)
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'oauth',
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.PUBLIC_CHANNEL_UNAVAILABLE, 3235, {
      reason: 'Channel not found. Check the channel ID, handle, or URL',
    })
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.noMatch), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(JSON.stringify({ items: [], pageInfo: { totalResults: 0 } }))
    })
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    const error = expectAuthFailure(result, EN.PUBLIC_CHANNEL_UNAVAILABLE, 3235, {
      reason: 'Channel not found. Check the channel ID, handle, or URL',
    })
    expect(error.message).toBe('Channel not found. Check the channel ID, handle, or URL.')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.zeroCountWithoutItems), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(200, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify({ pageInfo: { totalResults: 0 } }))
    })
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    const error = expectAuthFailure(result, EN.PUBLIC_CHANNEL_UNAVAILABLE, 3235, {
      reason: 'Channel not found. Check the channel ID, handle, or URL',
    })
    expect(error.message).toBe('Channel not found. Check the channel ID, handle, or URL.')
    expect(server.requests.map(({ url }) => url.pathname)).toStrictEqual(['/youtube/v3/channels'])
  })

  it.each(
    caseRows(cases.invalidLookup, {
      missingItems: {},
      multiple: { items: [item, item] },
      invalidId: { items: [{ id: 'not-a-channel' }] },
      nextPage: { items: [item], nextPageToken: 'next-page' },
      conflictingCount: { items: [], pageInfo: { totalResults: 1 } },
    }),
  )('$name', async ({ data }) => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(JSON.stringify(data))
    })
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    const error = expectFailureResult(result)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(server.requests).toHaveLength(1)
  })

  it.each(
    caseRows(cases.channelUnavailable, {
      notFound: {
        status: 404,
        googleReason: 'channelNotFound',
        reason: 'Channel not found. Check the channel ID, handle, or URL',
      },
      closed: {
        status: 403,
        googleReason: 'channelClosed',
        reason: 'The requested channel is closed',
      },
      suspended: {
        status: 403,
        googleReason: 'channelSuspended',
        reason: 'The requested channel is suspended',
      },
    }),
  )('$name', async ({ data: { status, googleReason, reason } }) => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(status)
      response.end(
        JSON.stringify({
          error: { message: 'private upstream message', errors: [{ reason: googleReason }] },
        }),
      )
    })
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    const error = expectAuthFailure(result, EN.PUBLIC_CHANNEL_UNAVAILABLE, 3235, { reason })
    expect(error.message).toBe(`${reason}.`)
    expect(server.requests.map(({ url }) => url.pathname)).toStrictEqual(['/youtube/v3/channels'])
  })

  it.each(
    caseRows(cases.http, {
      unauthorized: { status: 401, name: EN.YOUTUBE_AUTH_ERROR, code: 3008 },
      quota: { status: 403, name: EN.YOUTUBE_QUOTA_EXCEEDED, code: 3007 },
      unavailable: { status: 503, name: EN.YOUTUBE_API_ERROR, code: 3010 },
    }),
  )('$name', async ({ data: { status, name, code } }) => {
    const { server, client } = await startFixture((_request, response) => {
      response.writeHead(status)
      const errors = status === 403 ? [{ reason: 'quotaExceeded' }] : []
      response.end(JSON.stringify({ error: { message: 'private upstream message', errors } }))
    })
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    const error = expectAuthFailure(result, name, code, { httpStatus: status })
    expect(error.message).not.toContain('private upstream message')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.invalidJson), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end('{')
    })
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.YOUTUBE_BODY_ERROR, 3004)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.network), async () => {
    const { server, client } = await startFixture((request) => request.socket.destroy())
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.redirect), async () => {
    const { server, client } = await startFixture((request, response) => {
      if (request.url === '/redirect-target') {
        response.end(JSON.stringify({ items: [item] }))
        return
      }
      response.writeHead(307, { location: '/redirect-target' }).end()
    })
    const result = await fetchChannelIdForHandle(
      handle,
      client,
      'api-key',
      new AbortController().signal,
    )
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests.map(({ url }) => url.pathname)).toEqual(['/youtube/v3/channels'])
  })

  it(caseTitle(cases.alreadyAborted), async () => {
    const { server, client } = await startFixture((_request, response) => response.end())
    const reason = new Error('cancelled before lookup')
    await expect(
      fetchChannelIdForHandle(handle, client, 'api-key', AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(server.requests).toHaveLength(0)
  })

  it(caseTitle(cases.abortedDuringRequest), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during lookup')
    const { server, client } = await startFixture((_request, response) => {
      controller.abort(reason)
      response.end(JSON.stringify({ items: [item] }))
    })
    await expect(
      fetchChannelIdForHandle(handle, client, 'api-key', controller.signal),
    ).rejects.toBe(reason)
    expect(server.requests).toHaveLength(1)
  })
})
