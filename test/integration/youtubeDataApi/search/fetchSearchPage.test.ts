import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { describe, expect, it, onTestFinished } from 'vitest'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { fetchSearchPage } from '#src/youtubeDataApi/search/fetchSearchPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchSearchPageSuite } from '#test/cases/integration/youtubeDataApi/search/fetchSearchPage'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectAuthFailure, expectFailureResult } from '#test/helpers/resultAssertions'

const cases = fetchSearchPageSuite.cases
const endpoint = '/youtube/v3/search'
const token = ' +/次='
const channelId = 'UC' + 'a'.repeat(22)
const page = {
  conditions: {
    type: ['video', 'channel', 'playlist'],
    q: '京都|散歩 -雨',
    order: 'date',
    publishedAfter: '2026-10-01T00:00:00+09:00',
  },
  pageSize: 4,
} as const
const video = {
  id: { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT },
  snippet: { title: 'A walk', channelId },
}

/**
 * Start the test endpoint and point the API-key client at it.
 *
 * @param handler - Listener supplying a response for each recorded SDK request.
 * @returns A promise resolving to the local server and client for this test.
 */
const startFixture = async (handler: RequestListener) => {
  const server = await createYoutubeHttpServer(handler)
  onTestFinished(server.close)
  const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
  return { server, client }
}

describe('fetchSearchPage', () => {
  it(caseTitle(cases.pages), async () => {
    const headers: (string | undefined)[] = []
    const { server, client } = await startFixture((request, response) => {
      headers.push(request.headers.authorization)
      const body =
        headers.length === 1
          ? { items: [], nextPageToken: token }
          : { items: [video], regionCode: 'JP', pageInfo: { totalResults: 8, resultsPerPage: 1 } }
      response.end(JSON.stringify(body))
    })
    const signal = new AbortController().signal

    const first = await fetchSearchPage(page, client, signal)
    expect(first).toStrictEqual(
      success({
        items: [],
        regionCode: null,
        pageInfo: { totalResults: null, resultsPerPage: null },
        nextPageToken: token,
      }),
    )
    expect(server.requests).toHaveLength(1)

    const last = await fetchSearchPage({ ...page, pageToken: token }, client, signal)
    expect(last).toMatchObject({
      ok: true,
      data: {
        items: [
          {
            type: 'video',
            id: YTF.VIDEO_ID.DEFAULT,
            url: `https://www.youtube.com/watch?v=${YTF.VIDEO_ID.DEFAULT}`,
            title: 'A walk',
            channelId,
          },
        ],
        regionCode: 'JP',
        pageInfo: { totalResults: 8, resultsPerPage: 1 },
        nextPageToken: null,
      },
    })
    expect(headers).toStrictEqual([undefined, undefined])
    expect(server.requests).toHaveLength(2)
    for (const [index, { method, url }] of server.requests.entries()) {
      expect(method).toBe('GET')
      expect(url.pathname).toBe(endpoint)
      const query = new URLSearchParams(url.search)
      expect(query.getAll('type')).toStrictEqual(page.conditions.type)
      query.delete('type')
      const expected = {
        key: YTF.API_KEY.DUMMY,
        part: 'snippet',
        maxResults: '4',
        q: page.conditions.q,
        order: 'date',
        publishedAfter: page.conditions.publishedAfter,
        ...(index === 1 ? { pageToken: token } : {}),
      }
      expect(query.size).toBe(Object.keys(expected).length)
      expect(Object.fromEntries(query)).toStrictEqual(expected)
    }
  })

  it(caseTitle(cases.videoFilters), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(JSON.stringify({ items: [] }))
    })
    const filters = {
      channelId,
      location: '34.9858,135.7588',
      locationRadius: '5km',
      videoCaption: 'closedCaption',
      regionCode: 'JP',
    } as const
    const result = await fetchSearchPage(
      { conditions: { type: ['video'], ...filters }, pageSize: 50 },
      client,
      new AbortController().signal,
    )
    expect(result).toMatchObject({
      ok: true,
      data: { items: [], regionCode: null, nextPageToken: null },
    })
    expect(server.requests.map(({ url }) => Object.fromEntries(url.searchParams))).toStrictEqual([
      { key: YTF.API_KEY.DUMMY, part: 'snippet', type: 'video', maxResults: '50', ...filters },
    ])
  })

  it.each(
    caseRows(cases.rejection, {
      filter: {
        request: page,
        status: 400,
        reason: 'invalidSearchFilter',
        name: EN.INPUT_INVALID_SEARCH_CONDITIONS,
        code: 2014,
      },
      first: {
        request: page,
        status: 400,
        reason: 'invalidPageToken',
        name: EN.YOUTUBE_HTTP_ERROR,
        code: 3003,
      },
      continuation: {
        request: { ...page, pageToken: token },
        status: 400,
        reason: 'invalidPageToken',
        name: EN.INPUT_INVALID_SEARCH_CURSOR,
        code: 2015,
      },
      quota: {
        request: page,
        status: 403,
        reason: 'quotaExceeded',
        name: EN.YOUTUBE_QUOTA_EXCEEDED,
        code: 3007,
      },
      rate: {
        request: page,
        status: 429,
        reason: 'rateLimitExceeded',
        name: EN.YOUTUBE_RATE_LIMITED,
        code: 3011,
      },
      permission: {
        request: page,
        status: 403,
        reason: 'forbidden',
        name: EN.YOUTUBE_PERMISSION_ERROR,
        code: 3009,
      },
    }),
  )('$name', async ({ data: { request, status, reason, name, code } }) => {
    const { server, client } = await startFixture((_request, response) => {
      response
        .writeHead(status)
        .end(JSON.stringify({ error: { message: 'private failure', errors: [{ reason }] } }))
    })
    const result = await fetchSearchPage(request, client, new AbortController().signal)
    const error = expectFailureResult(result)
    expect(error.name).toBe(name)
    expect(error.code).toBe(code)
    expect(error).not.toHaveProperty('cause')
    expect(error.message).not.toContain('private failure')
    expect(error.message).not.toContain(page.conditions.q)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.invalidPage), async () => {
    const { server, client } = await startFixture((_request, response) => {
      response.end(
        JSON.stringify({ items: [video, { id: { kind: 'youtube#video' } }], nextPageToken: token }),
      )
    })
    const result = await fetchSearchPage(page, client, new AbortController().signal)
    const error = expectFailureResult(result)
    expect(error.name).toBe(EN.YOUTUBE_RESPONSE_INVALID)
    expect(error.code).toBe(3006)
    expect(result).not.toHaveProperty('data')
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.invalidJson), async () => {
    const { server, client } = await startFixture((_request, response) => response.end('{'))
    const result = await fetchSearchPage(page, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_BODY_ERROR, 3004)
    expect(server.requests).toHaveLength(1)
  })

  it(caseTitle(cases.redirect), async () => {
    const { server, client } = await startFixture((request, response) => {
      if (request.url === '/redirect-target') {
        response.end(JSON.stringify({ items: [] }))
        return
      }
      response.writeHead(307, { location: '/redirect-target' }).end()
    })
    const result = await fetchSearchPage(page, client, new AbortController().signal)
    expectAuthFailure(result, EN.YOUTUBE_NETWORK_ERROR, 3002)
    expect(server.requests.map(({ url }) => url.pathname)).toStrictEqual([endpoint])
  })

  it(caseTitle(cases.beforeAbort), async () => {
    const { server, client } = await startFixture((_request, response) => response.end())
    const reason = new Error('cancelled before searching')
    await expect(fetchSearchPage(page, client, AbortSignal.abort(reason))).rejects.toBe(reason)
    expect(server.requests).toHaveLength(0)
  })

  it(caseTitle(cases.duringAbort), async () => {
    const controller = new AbortController()
    const reason = new Error('cancelled during search')
    const { server, client } = await startFixture((_request, response) => {
      controller.abort(reason)
      response.end(JSON.stringify({ items: [] }))
    })
    await expect(fetchSearchPage(page, client, controller.signal)).rejects.toBe(reason)
    expect(server.requests).toHaveLength(1)
  })
})
