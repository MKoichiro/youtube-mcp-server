import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'

import type { Client } from '@modelcontextprotocol/client'
import { assert, expect } from 'vitest'

import type { AuthStoreState } from '#src/auth/store/authStoreState'
import { checkMySubscriptionsOutputSchema } from '#src/tools/checkMySubscriptions/schema/structuredContentSchema'
import { getChannelInfoOutputSchema } from '#src/tools/getChannelInfo/schema/structuredContentSchema'
import { getMyChannelInfoOutputSchema } from '#src/tools/getMyChannelInfo/schema/structuredContentSchema'
import { listMySubscriptionsOutputSchema } from '#src/tools/listMySubscriptions/schema/structuredContentSchema'
import { searchYoutubeOutputSchema } from '#src/tools/searchYoutube/schema/structuredContentSchema'
import {
  other,
  pendingTarget,
  personal,
  target,
  work,
} from '#test/fixtures/channelSubscriptionsGoogle'
import { expectChannelTools } from '#test/helpers/expectChannelTools'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const authorization = {
  version: 1,
  status: 'ready',
  activeChannelId: personal,
  clientConfig: { clientId: 'fixture-client', clientSecret: 'fixture-secret' },
  channels: [
    { channelId: personal, displayName: null, refreshToken: 'fixture-refresh' },
    { channelId: work, displayName: null, refreshToken: 'fixture-write-refresh' },
  ],
} satisfies AuthStoreState

/**
 * Call a tool whose response must contain matching structured data and JSON text.
 *
 * @param client - Connected MCP client.
 * @param name - Registered tool name.
 * @param input - Arguments sent by the client.
 * @param isError - Expected failure flag, false for a normal response.
 * @returns The structured response after validating the two representations.
 */
const call = async (
  client: Client,
  name: string,
  input: Record<string, unknown>,
  isError = false,
) => {
  const result = await client.callTool({ name, arguments: input })
  expect(result.isError, name).toBe(isError)
  expect(result.structuredContent).toBeDefined()
  expect(result.content).toEqual([{ type: 'text', text: JSON.stringify(result.structuredContent) }])
  return result.structuredContent
}

/**
 * Follow a channel from public search through owner details, listing pages and targeted checks.
 *
 * @param client - Connected MCP client.
 * @param recordPath - Synthetic credentials selected by the parent.
 * @returns The first listing cursor, used to verify that it stays out of logs.
 */
export const exerciseChannelSubscriptions = async (
  client: Client,
  recordPath: string,
): Promise<string> => {
  const { tools } = await client.listTools()
  expect(tools).toHaveLength(25)
  expectChannelTools(tools)
  const search = searchYoutubeOutputSchema.parse(
    await call(client, 'search-youtube', { q: 'fixture-query', types: ['channel'] }),
  )
  const selected = search.items[0]!
  expect(selected).toMatchObject({ type: 'channel', id: target })
  const inputs = {
    channels: [selected.id, '@fixture-walk', 'https://www.youtube.com/@fixture-walk/videos'],
  }
  const details = getChannelInfoOutputSchema.parse(
    await call(client, 'get-channel-info', { ...inputs, includeLocalizations: true }),
  )
  expect(details.results.map((row) => row.input)).toEqual(inputs.channels)
  for (const row of details.results) {
    expect(row.result).toMatchObject({
      channelId: target,
      title: 'Walks',
      localizations: { ja: { title: '散歩' } },
      unsubscribedTrailer: '01234567890',
      statistics: { subscriberCount: null, videoCount: '8' },
      publishedAt: '2012-01-01T00:00:00Z',
    })
    expect(row.result).not.toHaveProperty('ownerOnly')
  }
  for (const name of ['get-my-channel-info', 'list-my-subscriptions', 'check-my-subscriptions']) {
    expectMcpErrorContaining(
      await client.callTool({ name, arguments: name === 'check-my-subscriptions' ? inputs : {} }),
      '[3201]',
    )
  }
  const settings = { order: 'activity', pageSize: 1 }
  for (const id of [personal, work]) {
    await writeFile(recordPath, JSON.stringify({ ...authorization, activeChannelId: id }))
    const owner = getMyChannelInfoOutputSchema.parse(await call(client, 'get-my-channel-info', {}))
    expect(owner).toMatchObject({
      channelId: id,
      ownerOnly: { longUploadsStatus: 'allowed', likedVideosPlaylistId: 'fixture-likes' },
    })
    const page = listMySubscriptionsOutputSchema.parse(
      await call(client, 'list-my-subscriptions', settings),
    )
    expect(page).toMatchObject({
      activeChannelId: id,
      exceedsListingLimit: false,
      subscriptions: [{ channelId: id === personal ? other : target }],
    })
    const checks = checkMySubscriptionsOutputSchema.parse(
      await call(client, 'check-my-subscriptions', inputs),
    )
    expect(checks.activeChannelId).toBe(id)
    expect(checks.results).toEqual(
      inputs.channels.map((input) => ({
        input,
        channelId: target,
        status: id === personal ? 'notSubscribed' : 'subscribed',
        subscription: id === personal ? null : page.subscriptions[0],
        error: null,
      })),
    )
    if (id === personal) {
      expect(page.nextCursor).toBeNull()
      continue
    }
    const row = page.subscriptions[0]!
    expect(row).toMatchObject({
      subscribedAt: '2023-05-01T00:00:00Z',
      totalItemCount: 12,
      hasNewContent: true,
    })
    const linked = getChannelInfoOutputSchema.parse(
      await call(client, 'get-channel-info', {
        channels: [row.channelId],
        includeLocalizations: true,
      }),
    )
    expect(linked.results[0]?.result).toEqual(details.results[0]?.result)
    const cursor = page.nextCursor
    assert(cursor)
    const last = listMySubscriptionsOutputSchema.parse(
      await call(client, 'list-my-subscriptions', { cursor }),
    )
    expect(last).toMatchObject({
      activeChannelId: work,
      subscriptions: [{ channelId: other }],
      nextCursor: null,
    })
    await writeFile(recordPath, JSON.stringify(authorization))
    expectMcpErrorContaining(
      await client.callTool({ name: 'list-my-subscriptions', arguments: { cursor } }),
      '[2017]',
    )
    return cursor
  }
  throw new Error('Missing work channel page.')
}

/**
 * Abort a tool only after its targeted upstream request is pending.
 *
 * @param client - Connected MCP client.
 * @param recordPath - Marker prefix shared with the child process.
 * @param phase - Handle lookup or continuation of a targeted check.
 * @returns After both the client and the upstream fetch have observed cancellation.
 */
const cancel = async (client: Client, recordPath: string, phase: 'handle' | 'check') => {
  const controller = new AbortController()
  const request =
    phase === 'handle'
      ? { name: 'get-channel-info', arguments: { channels: ['@fixture-wait', other] } }
      : { name: 'check-my-subscriptions', arguments: { channels: [target, pendingTarget] } }
  const outcome = client
    .callTool(request, { signal: controller.signal, timeout: 15000 })
    .catch((error: unknown) => error)
  const prefix = recordPath + '.' + phase
  try {
    await expect.poll(() => existsSync(prefix + '.started'), { timeout: 8000 }).toBe(true)
    controller.abort('fixture-cancel-reason')
    const error = await outcome
    assert(error instanceof Error)
    expect(error.message).toContain('fixture-cancel-reason')
    await expect.poll(() => existsSync(prefix + '.aborted'), { timeout: 8000 }).toBe(true)
  } finally {
    controller.abort()
  }
}

/**
 * Distinguish bad arguments, no match, failed lookups and cancellation over MCP.
 *
 * @param client - Connected MCP client.
 * @param recordPath - Synthetic credentials and cancellation marker prefix.
 * @returns After both canceled calls and a subsequent successful call.
 */
export const exerciseChannelFailures = async (
  client: Client,
  recordPath: string,
): Promise<void> => {
  await writeFile(recordPath, JSON.stringify({ ...authorization, activeChannelId: work }))
  const invalid = await client.callTool({
    name: 'list-my-subscriptions',
    arguments: { cursor: 'fixture-invalid', pageSize: 1 },
  })
  expect(expectMcpErrorContaining(invalid, 'Input validation error:')).not.toMatch(/\[\d+\]$/)
  const tooMany = { channels: Array.from({ length: 11 }, (_, i) => '@fixture-' + i) }
  for (const name of ['get-channel-info', 'check-my-subscriptions']) {
    expectMcpErrorContaining(await client.callTool({ name, arguments: tooMany }), '[2016]')
  }
  const missing = checkMySubscriptionsOutputSchema.parse(
    await call(client, 'check-my-subscriptions', { channels: ['@fixture-missing'] }),
  )
  expect(missing.results).toMatchObject([{ status: 'unknown', error: { code: 3235 } }])
  const channels = [target, '@fixture-offline']
  const partial = getChannelInfoOutputSchema.parse(
    await call(client, 'get-channel-info', { channels }, true),
  )
  expect(partial.results).toMatchObject([
    { result: { channelId: target } },
    { error: { code: 3002 } },
  ])
  const checks = checkMySubscriptionsOutputSchema.parse(
    await call(client, 'check-my-subscriptions', { channels }, true),
  )
  expect(checks.results).toMatchObject([
    { status: 'subscribed', channelId: target },
    { status: 'unknown', error: { code: 3002 } },
  ])
  await cancel(client, recordPath, 'handle')
  await cancel(client, recordPath, 'check')
  expect(await call(client, 'get-my-channel-info', {})).toMatchObject({ channelId: work })
}

/**
 * Check the complete upstream sequence after shutdown, including absence of unexpected requests.
 *
 * @param requestsPath - Fixture request log, excluding the API key and access tokens.
 * @param failures - Whether this was the failure and cancellation scenario.
 * @returns After checking methods, paths, filters and continuation tokens.
 */
export const expectChannelRequests = async (
  requestsPath: string,
  failures: boolean,
): Promise<void> => {
  const history = (await readFile(requestsPath, 'utf8'))
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as unknown)
  const channels = { method: 'GET', path: '/youtube/v3/channels' }
  const mine = { ...channels, query: { mine: 'true' } }
  const detail = { ...channels, query: { id: target } }
  const subscriptions = { method: 'GET', path: '/youtube/v3/subscriptions' }
  const handle = { ...channels, query: { forHandle: '@fixture-walk' } }
  const listing = { ...subscriptions, query: { order: 'unread', maxResults: '1' } }
  const check = { ...subscriptions, query: { forChannelId: target } }
  const offline = { ...channels, query: { forHandle: '@fixture-offline' } }
  const batch = target + ',' + pendingTarget
  expect(history).toMatchObject(
    failures
      ? [
          { ...channels, query: { forHandle: '@fixture-missing' } },
          offline,
          detail,
          offline,
          check,
          { ...channels, query: { forHandle: '@fixture-wait' } },
          { ...subscriptions, query: { forChannelId: batch } },
          { ...subscriptions, query: { forChannelId: batch, pageToken: 'fixture-next-check' } },
          mine,
        ]
      : [
          { method: 'GET', path: '/youtube/v3/search' },
          handle,
          mine,
          listing,
          handle,
          check,
          mine,
          listing,
          handle,
          check,
          detail,
          { ...subscriptions, query: { order: 'unread', pageToken: 'fixture-page-two' } },
        ],
  )
}
