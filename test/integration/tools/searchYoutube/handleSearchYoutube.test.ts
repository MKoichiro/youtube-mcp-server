import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { assert, describe, expect, it, onTestFinished } from 'vitest'

import { success } from '#src/result/index'
import { handleSearchYoutube } from '#src/tools/searchYoutube/handleSearchYoutube'
import { searchYoutubeInputSchema } from '#src/tools/searchYoutube/schema/inputSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleSearchYoutubeSuite } from '#test/cases/integration/tools/searchYoutube/handleSearchYoutube'
import { YTF } from '#test/fixtures/youtube'
import { createYoutubeHttpServer } from '#test/fixtures/youtubeHttpServer'
import { expectFailureResult } from '#test/helpers/resultAssertions'

const cases = handleSearchYoutubeSuite.cases
const channelId = 'UCabcdefghijklmnopqrstuv'
const channelsPath = '/youtube/v3/channels'
const searchPath = '/youtube/v3/search'
const signal = new AbortController().signal
const emptyPage = {
  items: [],
  regionCode: null,
  pageInfo: { totalResults: null, resultsPerPage: null },
  nextCursor: null,
}

/**
 * Connect the API-key client to a loopback endpoint for one test.
 *
 * @param handler - Listener supplying channel and search responses.
 * @returns A promise resolving to the client and the ordered list of recorded requests.
 */
const startFixture = async (handler: RequestListener) => {
  const server = await createYoutubeHttpServer(handler)
  onTestFinished(server.close)
  const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl: server.rootUrl })
  return { client, requests: server.requests }
}

describe('handleSearchYoutube with the YouTube SDK', () => {
  it.each(
    caseRows(cases.handlePages, {
      handle: '@日本語',
      url: 'https://www.youtube.com/@日本語/streams',
    }),
  )('$name', async ({ data: channel }) => {
    const pageToken = ' +/次='
    const filters = { q: '京都|散歩 -雨', eventType: 'live', regionCode: 'JP' } as const
    const pageInfo = { totalResults: 12, resultsPerPage: 1 }
    const replies = [
      { items: [{ id: channelId }] },
      { items: [], nextPageToken: pageToken },
      {
        items: [{ id: { kind: 'youtube#video', videoId: YTF.VIDEO_ID.DEFAULT } }],
        regionCode: 'JP',
        pageInfo,
      },
    ]
    const headers: (string | undefined)[] = []
    const { client, requests } = await startFixture((request, response) => {
      headers.push(request.headers.authorization)
      response.end(JSON.stringify(replies.shift()))
    })

    const first = await handleSearchYoutube({ channel, pageSize: 3, ...filters }, client, signal)
    assert(first.ok && first.data.nextCursor !== null)
    expect(first.data).toStrictEqual({ ...emptyPage, nextCursor: first.data.nextCursor })
    expect(requests.map(({ url }) => url.pathname)).toStrictEqual([channelsPath, searchPath])
    expect(requests[0]!.url.searchParams.get('forHandle')).toBe('@日本語')

    const last = await handleSearchYoutube({ cursor: first.data.nextCursor }, client, signal)
    expect(last).toMatchObject({
      ok: true,
      data: {
        items: [{ type: 'video', id: YTF.VIDEO_ID.DEFAULT }],
        regionCode: 'JP',
        pageInfo,
        nextCursor: null,
      },
    })
    expect(requests.map(({ url }) => url.pathname)).toStrictEqual([
      channelsPath,
      searchPath,
      searchPath,
    ])
    expect(headers).toStrictEqual([undefined, undefined, undefined])
    for (const { method, url } of requests) {
      expect(method).toBe('GET')
      expect(url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
    }
    const params = {
      key: YTF.API_KEY.DUMMY,
      part: 'snippet',
      type: 'video',
      channelId,
      maxResults: '3',
      ...filters,
    }
    expect(requests.slice(1).map(({ url }) => Object.fromEntries(url.searchParams))).toStrictEqual([
      params,
      { ...params, pageToken },
    ])
  })

  it.each(
    caseRows(cases.direct, {
      id: { input: { channel: channelId }, criteria: { channelId } },
      url: {
        input: { channel: `youtube.com/channel/${channelId}/videos` },
        criteria: { channelId },
      },
      order: { input: { order: 'date' }, criteria: { order: 'date' } },
    }),
  )('$name', async ({ data: { input, criteria } }) => {
    const { client, requests } = await startFixture((_request, response) => {
      response.end(JSON.stringify({ items: [] }))
    })
    const result = await handleSearchYoutube(searchYoutubeInputSchema.parse(input), client, signal)
    expect(result).toStrictEqual(success(emptyPage))
    expect(requests.map(({ url }) => url.pathname)).toStrictEqual([searchPath])
    const params = new URLSearchParams(requests[0]!.url.search)
    expect(params.getAll('type')).toStrictEqual(['video', 'channel', 'playlist'])
    params.delete('type')
    expect(Object.fromEntries(params)).toStrictEqual({
      key: YTF.API_KEY.DUMMY,
      part: 'snippet',
      maxResults: '50',
      ...criteria,
    })
  })

  it.each(
    caseRows(cases.failure, {
      conflict: {
        input: { channel: '@study', types: ['playlist'], eventType: 'live' },
        code: 2014,
        paths: [],
        body: {},
      },
      channel: { input: { channel: 'Study' }, code: 2009, paths: [], body: {} },
      cursor: { input: { cursor: 'broken!' }, code: 2015, paths: [], body: {} },
      missing: {
        input: { channel: '@missing' },
        code: 3235,
        paths: [channelsPath],
        body: { items: [] },
      },
      invalidPage: {
        input: { q: 'study' },
        code: 3006,
        paths: [searchPath],
        body: { items: [{ id: { kind: 'youtube#video' } }], nextPageToken: 'next' },
      },
    }),
  )('$name', async ({ data: { input, code, paths, body } }) => {
    const { client, requests } = await startFixture((_request, response) => {
      response.end(JSON.stringify(body))
    })
    const result = await handleSearchYoutube(searchYoutubeInputSchema.parse(input), client, signal)
    expect(expectFailureResult(result).code).toBe(code)
    expect(result).not.toHaveProperty('data')
    expect(requests.map(({ url }) => url.pathname)).toStrictEqual(paths)
  })

  it(caseTitle(cases.beforeAbort), async () => {
    const { client, requests } = await startFixture((_request, response) => response.end())
    const reason = new Error('cancelled before lookup')
    await expect(
      handleSearchYoutube({ channel: '@study' }, client, AbortSignal.abort(reason)),
    ).rejects.toBe(reason)
    expect(requests).toHaveLength(0)
  })

  it.each(caseRows(cases.duringAbort, { lookup: channelsPath, search: searchPath }))(
    '$name',
    async ({ data: path }) => {
      const controller = new AbortController()
      const reason = new Error('cancelled during request')
      const { client, requests } = await startFixture((_request, response) => {
        controller.abort(reason)
        response.end(JSON.stringify({ items: path === channelsPath ? [{ id: channelId }] : [] }))
      })
      const input = path === channelsPath ? { channel: '@study' } : { q: 'study' }
      await expect(handleSearchYoutube(input, client, controller.signal)).rejects.toBe(reason)
      expect(requests.map(({ url }) => url.pathname)).toStrictEqual([path])
    },
  )
})
