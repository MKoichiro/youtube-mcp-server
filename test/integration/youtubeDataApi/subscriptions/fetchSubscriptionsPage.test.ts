import { assert, describe, expect, it, vi } from 'vitest'

import { fetchSubscriptionsPage } from '#src/youtubeDataApi/subscriptions/fetchSubscriptionsPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { fetchSubscriptionsPageSuite } from '#test/cases/integration/youtubeDataApi/subscriptions/fetchSubscriptionsPage'
import { startSubscriptionServer, subscriberId } from '#test/fixtures/subscriptions'

const cases = fetchSubscriptionsPageSuite.cases
const signal = new AbortController().signal
const target = 'UCabcdefghijklmnopqrstuv'
const another = 'UCabcdefghijklmnopqrstu0'
const list = {
  kind: 'list',
  activeChannelId: subscriberId,
  order: 'activity',
  pageSize: 7,
  includeDescription: true,
} as const
const check = {
  kind: 'check',
  activeChannelId: subscriberId,
  channelIds: [target, another],
  includeDescription: false,
} as const
const parts = ['id', 'snippet', 'contentDetails', 'subscriberSnippet']
const fields =
  'items(id,snippet(channelId,resourceId(kind,channelId),title,description,publishedAt,thumbnails),' +
  'contentDetails(totalItemCount,newItemCount,activityType),' +
  'subscriberSnippet(channelId,title,description,thumbnails)),pageInfo(totalResults,resultsPerPage),nextPageToken'
const item = {
  id: 'subscription-1',
  snippet: { channelId: subscriberId, resourceId: { kind: 'youtube#channel', channelId: target } },
}

describe('fetchSubscriptionsPage', () => {
  it(caseTitle(cases.list), async () => {
    const { requests, headers, youtubeClient } = await startSubscriptionServer((_req, res) => {
      res.end(
        JSON.stringify({
          items: [item],
          nextPageToken: 'next',
          pageInfo: { totalResults: 8, resultsPerPage: 1 },
        }),
      )
    })
    const result = await fetchSubscriptionsPage(list, youtubeClient, signal)
    assert(result.ok)
    expect(result.data).toStrictEqual({
      items: [{ channelId: target, subscription: { ok: true, data: item } }],
      pageInfo: { totalResults: 8, resultsPerPage: 1 },
      nextPageToken: 'next',
    })
    expect(headers).toStrictEqual(['Bearer subscription-token'])
    expect(requests).toHaveLength(1)
    const { url, method } = requests[0]!
    expect(method).toBe('GET')
    expect(url.pathname).toBe('/youtube/v3/subscriptions')
    const query = url.searchParams
    expect(query.getAll('part')).toStrictEqual(parts)
    expect(query.get('mine')).toBe('true')
    expect(query.get('fields')).toBe(fields)
    expect(query.get('maxResults')).toBe('7')
    expect(query.get('order')).toBe('unread')
    expect(query.size).toBe(parts.length + 4)
  })

  it(caseTitle(cases.check), async () => {
    const { requests, headers, youtubeClient } = await startSubscriptionServer((_req, res) => {
      res.end(JSON.stringify({ items: [item], nextPageToken: 'more' }))
    })
    const result = await fetchSubscriptionsPage(
      { ...check, pageToken: 'token+/=' },
      youtubeClient,
      signal,
    )
    assert(result.ok)
    expect(result.data.nextPageToken).toBe('more')
    expect(result.data.items).toHaveLength(1)
    expect(headers).toStrictEqual(['Bearer subscription-token'])
    expect(requests).toHaveLength(1)
    const { url } = requests[0]!
    expect(url.pathname).toBe('/youtube/v3/subscriptions')
    const query = url.searchParams
    expect(query.getAll('part')).toStrictEqual(parts)
    expect(query.get('fields')).toBe(fields.replaceAll('description,', ''))
    expect(query.get('mine')).toBe('true')
    expect(query.get('maxResults')).toBe('50')
    expect(query.get('pageToken')).toBe('token+/=')
    expect(query.getAll('forChannelId')).toStrictEqual([target + ',' + another])
    expect(query.size).toBe(parts.length + 5)
  })

  it.each(caseRows(cases.invalid, { empty: [], duplicate: [target, target], invalid: ['bad'] }))(
    '$name',
    async ({ data }) => {
      const { requests, youtubeClient } = await startSubscriptionServer((_req, res) => res.end())
      await expect(
        fetchSubscriptionsPage({ ...check, channelIds: data }, youtubeClient, signal),
      ).rejects.toThrow(RangeError)
      expect(requests).toHaveLength(0)
    },
  )

  it.each(
    caseRows(cases.rejection, {
      first: { request: list, status: 400, reason: 'invalidPageToken', code: 3003 },
      cursor: {
        request: { ...list, pageToken: 'next' },
        status: 400,
        reason: 'invalidPageToken',
        code: 2017,
      },
      internal: {
        request: { ...check, pageToken: 'next' },
        status: 400,
        reason: 'invalidPageToken',
        code: 3003,
      },
      denied: { request: list, status: 403, reason: 'forbidden', code: 3009 },
      quota: { request: list, status: 403, reason: 'quotaExceeded', code: 3007 },
      rate: { request: list, status: 429, reason: 'rateLimitExceeded', code: 3011 },
      service: { request: check, status: 503, reason: 'backendError', code: 3010 },
    }),
  )('$name', async ({ data }) => {
    const { requests, youtubeClient } = await startSubscriptionServer((_req, res) => {
      res
        .writeHead(data.status)
        .end(JSON.stringify({ error: { errors: [{ reason: data.reason }] } }))
    })
    const result = await fetchSubscriptionsPage(data.request, youtubeClient, signal)
    expect(result).toMatchObject({ ok: false, error: { code: data.code } })
    expect(result).not.toHaveProperty('data')
    expect(requests).toHaveLength(1)
    const query = requests[0]!.url.searchParams
    expect(query.get('pageToken')).toBe('pageToken' in data.request ? data.request.pageToken : null)
    expect(query.has('forChannelId')).toBe(data.request.kind === 'check')
  })

  it.each(
    caseRows(cases.failure, {
      body: 3004,
      timeout: 3001,
      cancel: null,
      network: 3002,
    }),
  )('$name', async ({ data }) => {
    const caller = new AbortController()
    const deadline = new AbortController()
    const reason = new Error('cancel subscription request')
    const { requests, youtubeClient } = await startSubscriptionServer((req, res) => {
      if (data === 3004) {
        res.end('{"items":')
      } else if (data === 3002) {
        req.socket.destroy()
      } else if (data === 3001) {
        deadline.abort()
      } else {
        caller.abort(reason)
      }
    })
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal)
    const result = fetchSubscriptionsPage(list, youtubeClient, caller.signal)
    if (data === null) {
      await expect(result).rejects.toBe(reason)
    } else {
      const failure = await result
      expect(failure).toMatchObject({ ok: false, error: { code: data } })
      expect(failure).not.toHaveProperty('data')
      expect(failure).not.toHaveProperty('error.cause')
    }
    expect(timer).toHaveBeenCalledWith(10_000)
    expect(requests).toHaveLength(1)
  })
})
