import type { RequestListener } from 'node:http'

import { assert, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import { handleListMySubscriptions } from '#src/tools/listMySubscriptions/handleListMySubscriptions'
import {
  type ListMySubscriptionsInput,
  listMySubscriptionsInputSchema,
} from '#src/tools/listMySubscriptions/schema/inputSchema'
import { listMySubscriptionsOutputSchema } from '#src/tools/listMySubscriptions/schema/structuredContentSchema'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleListMySubscriptionsSuite } from '#test/cases/integration/tools/listMySubscriptions/handleListMySubscriptions'
import { startSubscriptionServer, subscriberId } from '#test/fixtures/subscriptions'

const cases = handleListMySubscriptionsSuite.cases
const signal = new AbortController().signal

/**
 * Supplies the selected subscriber with a real SDK client for the test endpoint.
 *
 * @param handler - Provides each page or rejection for the SDK.
 * @returns A promise resolving to the observed requests and selection spies.
 */
const start = async (handler: RequestListener) => {
  const { requests, headers, youtubeClient } = await startSubscriptionServer(handler)
  const confirm = vi.fn().mockResolvedValue(success(undefined))
  const getClient = vi
    .fn<GetActiveChannelClient>()
    .mockResolvedValue(
      success({ channelId: subscriberId, youtubeClient, confirmStillActive: confirm }),
    )
  return { requests, headers, getClient, confirm }
}

/**
 * Creates distinct subscriptions whose target and subscriber IDs cannot coincide.
 *
 * @param index - One-based subscription number.
 * @returns A subscription row with a unique channel and a short description.
 */
const row = (index: number) => ({
  id: 'sub-' + index,
  snippet: {
    channelId: subscriberId,
    resourceId: { kind: 'youtube#channel', channelId: 'UC' + String(index).padStart(22, '0') },
    title: 'Walk ' + index,
    description: '京都散歩',
  },
  subscriberSnippet: { channelId: subscriberId, title: 'Personal', description: '春の京都' },
})

describe('list-my-subscriptions with the YouTube SDK', () => {
  it.each(
    caseRows(cases.continue, {
      defaults: { input: {}, order: 'relevance', wire: 'relevance', size: 50, text: 500 },
      alphabet: {
        input: { order: 'alphabetical', pageSize: 1, descriptionMaxChars: 0 },
        order: 'alphabetical',
        wire: 'alphabetical',
        size: 1,
        text: 0,
      },
      activity: {
        input: { order: 'activity', pageSize: 10, descriptionMaxChars: 2 },
        order: 'activity',
        wire: 'unread',
        size: 10,
        text: 2,
      },
    }),
  )('$name', async ({ data }) => {
    const next = 'page +/次='
    let page = 0
    const { requests, headers, getClient, confirm } = await start((_req, res) => {
      page++
      res.end(JSON.stringify({ items: [row(page)], nextPageToken: page === 1 ? next : null }))
    })
    const first = await handleListMySubscriptions(
      listMySubscriptionsInputSchema.parse(data.input),
      getClient,
      signal,
    )
    assert(first.ok && first.data.nextCursor !== null)
    expect(requests).toHaveLength(1)
    expect(
      JSON.parse(Buffer.from(first.data.nextCursor, 'base64url').toString('utf8')),
    ).toStrictEqual({
      version: 1,
      tool: 'list-my-subscriptions',
      channelId: subscriberId,
      order: data.order,
      pageSize: data.size,
      descriptionMaxChars: data.text,
      pageToken: next,
    })
    const last = await handleListMySubscriptions(
      { cursor: first.data.nextCursor },
      getClient,
      signal,
    )
    assert(last.ok)
    expect(last.data.nextCursor).toBeNull()
    expect(headers).toStrictEqual(['Bearer subscription-token', 'Bearer subscription-token'])
    expect(requests).toHaveLength(2)
    expect(getClient).toHaveBeenCalledTimes(2)
    expect(confirm).toHaveBeenCalledTimes(2)
    for (const [index, result] of [first.data, last.data].entries()) {
      const { url } = requests[index]!
      expect(url.pathname).toBe('/youtube/v3/subscriptions')
      const query = url.searchParams
      expect(query.get('order')).toBe(data.wire)
      expect(query.get('maxResults')).toBe(String(data.size))
      expect(query.get('pageToken')).toBe(index === 0 ? null : next)
      expect(query.get('fields')?.includes('description')).toBe(data.text !== 0)
      expect(query.has('forChannelId')).toBe(false)
      expect(result.activeChannelId).toBe(subscriberId)
      expect(result.subscriber?.title).toBe('Personal')
      expect(result.subscriptions[0]?.subscriptionId).toBe('sub-' + (index + 1))
      expect(result.exceedsListingLimit).toBeNull()
      expect(result.pageInfo).toStrictEqual({ totalResults: null, resultsPerPage: null })
      if (data.text === 0) {
        expect(result.subscriber).not.toHaveProperty('description')
        expect(result.subscriptions[0]).not.toHaveProperty('description')
      } else {
        expect(result.subscriber).toMatchObject({
          description: '春の京都'.slice(0, data.text),
          descriptionTruncated: data.text === 2,
        })
        expect(result.subscriptions[0]).toMatchObject({
          description: '京都散歩'.slice(0, data.text),
          descriptionTruncated: data.text === 2,
        })
      }
      expect(listMySubscriptionsOutputSchema.parse(result)).toStrictEqual(result)
    }
  })

  it(caseTitle(cases.subscriber), async () => {
    const items = [
      { ...row(3), subscriberSnippet: { channelId: subscriberId } },
      {
        ...row(1),
        subscriberSnippet: {
          channelId: subscriberId,
          title: 'First',
          thumbnails: { default: { url: 'icon' } },
        },
      },
      row(2),
    ]
    const { requests, getClient } = await start((_req, res) => res.end(JSON.stringify({ items })))
    const result = await handleListMySubscriptions({}, getClient, signal)
    assert(result.ok)
    expect(result.data.subscriber).toStrictEqual({
      title: 'First',
      description: null,
      descriptionTruncated: false,
      thumbnails: { default: { url: 'icon', width: null, height: null } },
    })
    expect(result.data.subscriptions.map((item) => item.subscriptionId)).toStrictEqual([
      'sub-3',
      'sub-1',
      'sub-2',
    ])
    for (const entry of result.data.subscriptions) {
      expect(entry).not.toHaveProperty('subscriber')
      expect(entry).not.toHaveProperty('subscriberSnippet')
      expect(entry.channelId).not.toBe(subscriberId)
    }
    expect(requests).toHaveLength(1)
  })

  it(caseTitle(cases.limit), async () => {
    let offset = 0
    const { requests, getClient, confirm } = await start((_req, res) => {
      const items = Array.from({ length: 50 }, (_, i) => row(offset + i + 1))
      offset += items.length
      res.end(
        JSON.stringify({
          items,
          pageInfo: { totalResults: 1500, resultsPerPage: 50 },
          nextPageToken: offset < 1000 ? 'after-' + offset : undefined,
        }),
      )
    })
    let input: ListMySubscriptionsInput = {}
    for (let number = 1; number <= 20; number++) {
      const result = await handleListMySubscriptions(input, getClient, signal)
      assert(result.ok)
      const page = result.data
      expect(requests).toHaveLength(number)
      const url = requests[number - 1]!.url
      expect(url.pathname).toBe('/youtube/v3/subscriptions')
      expect(url.searchParams.get('maxResults')).toBe('50')
      expect(url.searchParams.get('pageToken')).toBe(
        number === 1 ? null : 'after-' + (number - 1) * 50,
      )
      expect(page.pageInfo).toStrictEqual({ totalResults: 1500, resultsPerPage: 50 })
      expect(page.exceedsListingLimit).toBe(true)
      expect(page.subscriptions.map((item) => item.subscriptionId)).toStrictEqual(
        Array.from({ length: 50 }, (_, i) => 'sub-' + ((number - 1) * 50 + i + 1)),
      )
      if (number < 20) {
        assert(page.nextCursor !== null)
        input = { cursor: page.nextCursor }
      } else {
        expect(page.nextCursor).toBeNull()
      }
    }
    expect(confirm).toHaveBeenCalledTimes(20)
    expect(getClient).toHaveBeenCalledTimes(20)
  })

  it(caseTitle(cases.rejection), async () => {
    const { requests, getClient, confirm } = await start((_req, res) => {
      if (requests.length === 1) {
        res.end(JSON.stringify({ items: [row(1)], nextPageToken: 'expired' }))
      } else {
        res
          .writeHead(400)
          .end(JSON.stringify({ error: { errors: [{ reason: 'invalidPageToken' }] } }))
      }
    })
    const first = await handleListMySubscriptions({}, getClient, signal)
    assert(first.ok && first.data.nextCursor !== null)
    const last = await handleListMySubscriptions(
      { cursor: first.data.nextCursor },
      getClient,
      signal,
    )
    expect(last).toMatchObject({ ok: false, error: { code: 2017 } })
    expect(last).not.toHaveProperty('data')
    expect(requests).toHaveLength(2)
    expect(confirm).toHaveBeenCalledTimes(1)
  })
})
