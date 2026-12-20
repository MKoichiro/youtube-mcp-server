import type { RequestListener } from 'node:http'

import { youtube } from '@googleapis/youtube'
import { assert, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import { handleCheckMySubscriptions } from '#src/tools/checkMySubscriptions/handleCheckMySubscriptions'
import { checkMySubscriptionsInputSchema } from '#src/tools/checkMySubscriptions/schema/inputSchema'
import { checkMySubscriptionsOutputSchema } from '#src/tools/checkMySubscriptions/schema/structuredContentSchema'
import { handleListMySubscriptions } from '#src/tools/listMySubscriptions/handleListMySubscriptions'
import { encodeSubscriptionCursor } from '#src/tools/listMySubscriptions/subscriptionCursorCodec'
import { createToolRunner } from '#src/tools/runTool'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { handleCheckMySubscriptionsSuite } from '#test/cases/integration/tools/checkMySubscriptions/handleCheckMySubscriptions'
import { startSubscriptionServer, subscriberId } from '#test/fixtures/subscriptions'
import { YTF } from '#test/fixtures/youtube'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = handleCheckMySubscriptionsSuite.cases
const a = 'UCabcdefghijklmnopqrstuv'
const b = 'UC0123456789012345678902'
const c = 'UC0123456789012345678900'
const signal = new AbortController().signal
const token = 'Bearer subscription-token'

/**
 * Supplies the same endpoint to the API-key and OAuth clients so their requests can be compared.
 *
 * @param handler - Local responder for channel and subscription requests.
 * @returns A promise resolving to both clients, selection spies and the recorded HTTP requests.
 */
const start = async (handler: RequestListener) => {
  const { youtubeClient, rootUrl, requests, headers } = await startSubscriptionServer(handler)
  const client = youtube({ version: 'v3', auth: YTF.API_KEY.DUMMY, rootUrl })
  const confirm = vi
    .fn<ActiveChannelClient['confirmStillActive']>()
    .mockResolvedValue(success(undefined))
  const getClient = vi
    .fn<GetActiveChannelClient>()
    .mockResolvedValue(
      success({ channelId: subscriberId, youtubeClient, confirmStillActive: confirm }),
    )
  return { client, getClient, confirm, requests, headers }
}

/**
 * Provides a complete, identifiable row without requiring display data beyond the two descriptions.
 *
 * @param id - Subscribed channel ID.
 * @param title - Subscriber name, defaulting to Personal.
 * @returns A raw subscription resource.
 */
const row = (id: string, title = 'Personal') => ({
  id: 'sub-' + id,
  snippet: {
    channelId: subscriberId,
    resourceId: { kind: 'youtube#channel', channelId: id },
    description: '京都散歩',
  },
  subscriberSnippet: { channelId: subscriberId, title, description: '今日の京都' },
})

/**
 * Exercises the shared runner without registering the tool.
 *
 * @param fixture - Test clients for public and authorized requests.
 * @param channels - Original input references.
 * @returns A promise resolving to the MCP execution flag and validated result body.
 */
const run = async (fixture: Awaited<ReturnType<typeof start>>, channels: string[]) => {
  const { runTool } = createToolRunner()
  const result = await runTool('check-my-subscriptions', signal, (requestSignal) =>
    handleCheckMySubscriptions(
      checkMySubscriptionsInputSchema.parse({ channels }),
      fixture.client,
      fixture.getClient,
      requestSignal,
    ),
  )
  const body = checkMySubscriptionsOutputSchema.parse(result.structuredContent)
  expect(result.content).toStrictEqual([
    { type: 'text', text: JSON.stringify(result.structuredContent) },
  ])
  expect(fixture.confirm).toHaveBeenCalledTimes(1)
  return { body, isError: result.isError }
}

describe('check-my-subscriptions with the YouTube SDK', () => {
  it(caseTitle(cases.aliases), async () => {
    const fixture = await start((req, res) =>
      res.end(
        JSON.stringify({
          items: req.headers.authorization ? [row(a), row(b)] : [{ id: a }],
        }),
      ),
    )
    const channels = [b, '@walk', a, 'youtube.com/@walk/videos']
    const { body, isError } = await run(fixture, channels)
    expect(isError).toBe(false)
    expect(body.results.map((r) => r.input)).toEqual(channels)
    expect(body.results.map((r) => r.subscription?.channelId)).toEqual([b, a, a, a])
    expect(body.results.map((r) => r.status)).toEqual(Array<string>(4).fill('subscribed'))
    expect(body.results[1]?.subscription).toStrictEqual(body.results[2]?.subscription)
    expect(body.subscriber?.title).toBe('Personal')
    expect(fixture.headers).toEqual([undefined, token])
    const [lookup, check] = fixture.requests
    expect(lookup!.url.searchParams.get('forHandle')).toBe('@walk')
    expect(lookup!.url.searchParams.get('part')).toBe('id')
    expect(lookup!.url.searchParams.get('key')).toBe(YTF.API_KEY.DUMMY)
    expect(check!.url.searchParams.get('forChannelId')).toBe([b, a].join(','))
    expect(check!.url.searchParams.has('key')).toBe(false)
    expect(check!.url.searchParams.get('mine')).toBe('true')
    expect(fixture.getClient).toHaveBeenCalledExactlyOnceWith('read', signal)
  })
  it.each(caseRows(cases.batch, { full: 50, short: 7 }))('$name', async ({ data: size }) => {
    const channels = Array.from({ length: size }, (_, i) => 'UC' + String(i).padStart(22, '0'))
    const subscribed = channels.filter((_, i) => i % 2 === 0)
    const other = channels.filter((_, i) => i % 2 === 1)
    const fixture = await start((req, res) => {
      const items = req.headers.authorization
        ? subscribed.map((id) => row(id)).reverse()
        : other.map((id) => ({ id })).reverse()
      res.end(JSON.stringify({ items, pageInfo: { totalResults: items.length } }))
    })
    const { body, isError } = await run(fixture, channels)
    expect(isError).toBe(false)
    expect(fixture.headers).toEqual([token, undefined])
    const query = fixture.requests[0]!.url.searchParams
    expect(query.getAll('forChannelId')).toEqual([channels.join(',')])
    expect(query.get('maxResults')).toBe('50')
    expect(fixture.requests[1]!.url.searchParams.getAll('id')).toEqual(other)
    expect(body.results.map((r) => r.input)).toEqual(channels)
    expect(body.results.map((r) => r.status)).toEqual(
      channels.map((_, i) => (i % 2 === 0 ? 'subscribed' : 'notSubscribed')),
    )
    expect(
      body.results.flatMap((r) => (r.subscription ? [r.subscription.subscriptionId] : [])),
    ).toEqual(subscribed.map((id) => 'sub-' + id))
  })

  it(caseTitle(cases.statuses), async () => {
    const fixture = await start((req, res) =>
      res.end(JSON.stringify({ items: req.headers.authorization ? [row(a)] : [{ id: b }] })),
    )
    const { body, isError } = await run(fixture, [a, b, c])
    expect(isError).toBe(false)
    expect(body.results).toMatchObject([
      {
        channelId: a,
        status: 'subscribed',
        subscription: { subscriptionId: 'sub-' + a },
        error: null,
      },
      { channelId: b, status: 'notSubscribed', subscription: null, error: null },
      { channelId: c, status: 'unknown', subscription: null, error: { code: 3235 } },
    ])
    expect(fixture.headers).toEqual([token, undefined])
    expect(fixture.requests[1]!.url.searchParams.getAll('id')).toEqual([b, c])
    expect(fixture.requests[1]!.url.searchParams.get('part')).toBe('id')
  })
  it(caseTitle(cases.verified), async () => {
    const fixture = await start((req, res) =>
      res.end(
        JSON.stringify(
          req.headers.authorization ? { pageInfo: { totalResults: 0 } } : { items: [{ id: a }] },
        ),
      ),
    )
    const { body, isError } = await run(fixture, [a, '@walk'])
    expect(isError).toBe(false)
    expect(body.results.map((r) => r.status)).toEqual(['notSubscribed', 'notSubscribed'])
    expect(body.subscriber).toBeNull()
    expect(body.activeChannelId).toBe(subscriberId)
    expect(fixture.headers).toEqual([undefined, token])
    expect(fixture.requests[1]!.url.searchParams.get('forChannelId')).toBe(a)
  })
  it.each(caseRows(cases.failure, { invalid: 'invalid', empty: 'empty', rejection: 'rejection' }))(
    '$name',
    async ({ data }) => {
      const fixture = await start((req, res) => {
        if (req.headers.authorization) {
          res.end(JSON.stringify({ items: [row(a), row(b)] }))
        } else if (data === 'rejection') {
          res
            .writeHead(404)
            .end(JSON.stringify({ error: { errors: [{ reason: 'channelNotFound' }] } }))
        } else {
          res.end(JSON.stringify({ items: [] }))
        }
      })
      const { body, isError } = await run(fixture, [
        a,
        b,
        b,
        a,
        data === 'invalid' ? 'invalid' : '@missing',
      ])
      expect(isError).toBe(data === 'rejection')
      expect(body.results.slice(0, 4).every((r) => r.status === 'subscribed')).toBe(true)
      expect(body.results[4]).toMatchObject({
        channelId: null,
        status: 'unknown',
        error: { code: data === 'invalid' ? 2009 : 3235 },
      })
      expect(fixture.requests).toHaveLength(data === 'invalid' ? 1 : 2)
    },
  )
  it(caseTitle(cases.timeout), async () => {
    const deadline = new AbortController()
    const fixture = await start((req, res) => {
      if (req.headers.authorization) {
        res.end(JSON.stringify({ items: [row(a)] }))
      } else {
        deadline.abort()
      }
    })
    using timer = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal)
    const { body, isError } = await run(fixture, [a, b, c])
    expect(isError).toBe(true)
    expect(body.results).toMatchObject([
      { status: 'subscribed' },
      { status: 'unknown', error: { code: 3001 } },
      { status: 'unknown', error: { code: 3001 } },
    ])
    expect(fixture.headers).toEqual([token, undefined])
    expect(timer).toHaveBeenCalledWith(10000)
  })
  it(caseTitle(cases.pages), async () => {
    const next = 'next+/='
    const fixture = await start((req, res) => {
      const second = new URL(req.url!, 'http://localhost').searchParams.has('pageToken')
      res.end(
        JSON.stringify({
          items: [second ? row(a, 'Later') : row(b, 'First')],
          pageInfo: { totalResults: 2 },
          nextPageToken: second ? null : next,
        }),
      )
    })
    const result = await handleCheckMySubscriptions(
      { channels: [a, b], descriptionMaxChars: 2 },
      fixture.client,
      fixture.getClient,
      signal,
    )
    assert(result.ok)
    expect(result.data.subscriber).toMatchObject({
      title: 'First',
      description: '今日',
      descriptionTruncated: true,
    })
    expect(result.data.results.map((r) => r.channelId)).toEqual([a, b])
    expect(result.data.results[0]?.subscription?.description).toBe('京都')
    expect(result.data).not.toHaveProperty('nextCursor')
    expect(fixture.headers).toEqual([token, token])
    expect(fixture.requests.map((r) => r.url.searchParams.get('pageToken'))).toEqual([null, next])
    expect(fixture.requests.map((r) => r.url.searchParams.get('forChannelId'))).toEqual([
      a + ',' + b,
      a + ',' + b,
    ])
    expect(fixture.confirm).toHaveBeenCalledTimes(1)
  })
  it(caseTitle(cases.limit), async () => {
    const fixture = await start((req, res) => {
      const targeted = new URL(req.url!, 'http://localhost').searchParams.has('forChannelId')
      const items = targeted
        ? [row(a)]
        : Array.from({ length: 50 }, (_, i) => row('UC' + String(951 + i).padStart(22, '0')))
      res.end(JSON.stringify({ items, pageInfo: { totalResults: targeted ? 1 : 1500 } }))
    })
    const cursor = encodeSubscriptionCursor({
      version: 1,
      tool: 'list-my-subscriptions',
      channelId: subscriberId,
      order: 'relevance',
      pageSize: 50,
      descriptionMaxChars: 0,
      pageToken: 'after-950',
    })
    const last = await handleListMySubscriptions({ cursor }, fixture.getClient, signal)
    assert(last.ok)
    expect(last.data).toMatchObject({
      nextCursor: null,
      exceedsListingLimit: true,
      pageInfo: { totalResults: 1500 },
    })
    expect(last.data.subscriptions.some((item) => item.channelId === a)).toBe(false)
    const result = await handleCheckMySubscriptions(
      { channels: [a], descriptionMaxChars: 0 },
      fixture.client,
      fixture.getClient,
      signal,
    )
    assert(result.ok)
    expect(result.data.results[0]?.status).toBe('subscribed')
    expect(result.data.results[0]?.subscription).not.toHaveProperty('description')
    expect(result.data.subscriber).not.toHaveProperty('description')
    expect(fixture.requests).toHaveLength(2)
    const query = fixture.requests[1]!.url.searchParams
    expect(query.get('forChannelId')).toBe(a)
    expect(query.has('pageToken')).toBe(false)
    expect(query.get('fields')).not.toContain('description')
  })
})
