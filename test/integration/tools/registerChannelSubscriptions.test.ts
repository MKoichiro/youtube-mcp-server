import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerCheckMySubscriptions } from '#src/tools/checkMySubscriptions/registerCheckMySubscriptions'
import { registerGetChannelInfo } from '#src/tools/getChannelInfo/registerGetChannelInfo'
import { registerGetMyChannelInfo } from '#src/tools/getMyChannelInfo/registerGetMyChannelInfo'
import { registerListMySubscriptions } from '#src/tools/listMySubscriptions/registerListMySubscriptions'
import { createToolRunner, type RunTool } from '#src/tools/runTool'
import { caseRows } from '#test/cases/helpers'
import { registerChannelSubscriptionsSuite } from '#test/cases/integration/tools/registerChannelSubscriptions'
import { startSubscriptionServer, subscriberId } from '#test/fixtures/subscriptions'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

const channelId = 'UCabcdefghijklmnopqrstuv'
const oauth = 'Bearer subscription-token'

describe('channel and subscription registrations', () => {
  it.each(
    caseRows(registerChannelSubscriptionsSuite.cases.contract, {
      publicDetails: {
        name: 'get-channel-info',
        invalid: { channels: [] },
        valid: { channels: [channelId] },
        body: { results: [{ result: { channelId }, error: null }] },
        headers: [undefined],
      },
      owner: {
        name: 'get-my-channel-info',
        invalid: { channels: [channelId] },
        valid: {},
        body: { channelId: subscriberId, ownerOnly: { longUploadsStatus: 'allowed' } },
        headers: [oauth],
      },
      listing: {
        name: 'list-my-subscriptions',
        invalid: { pageSize: 1, cursor: 'opaque' },
        valid: { pageSize: 1 },
        body: { activeChannelId: subscriberId, subscriptions: [], nextCursor: null },
        headers: [oauth],
      },
      check: {
        name: 'check-my-subscriptions',
        invalid: { channels: '@walk' },
        valid: { channels: ['@walk'] },
        body: { activeChannelId: subscriberId, results: [{ channelId, status: 'notSubscribed' }] },
        headers: [undefined, oauth],
      },
    } as const),
  )('$name', async ({ data: { name, invalid, valid, body, headers } }) => {
    const fixture = await startSubscriptionServer((request, response) => {
      const url = new URL(request.url!, 'http://localhost')
      const items =
        url.pathname === '/youtube/v3/subscriptions'
          ? []
          : url.searchParams.has('mine')
            ? [{ id: subscriberId, status: { longUploadsStatus: 'allowed' } }]
            : [{ id: channelId }]
      response.end(JSON.stringify({ items }))
    })
    const apiKeyClient = youtube({
      version: 'v3',
      rootUrl: fixture.rootUrl,
      auth: YTF.API_KEY.DUMMY,
    })
    const confirm = vi.fn().mockResolvedValue(success(undefined))
    const getClient = vi.fn<GetActiveChannelClient>().mockResolvedValue(
      success({
        channelId: subscriberId,
        youtubeClient: fixture.youtubeClient,
        confirmStillActive: confirm,
      }),
    )
    const server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
    const runner = createToolRunner()
    const runTool = vi.fn<RunTool>(runner.runTool)
    switch (name) {
      case 'get-channel-info':
        registerGetChannelInfo(server, apiKeyClient, runTool)
        break
      case 'get-my-channel-info':
        registerGetMyChannelInfo(server, getClient, runTool)
        break
      case 'list-my-subscriptions':
        registerListMySubscriptions(server, getClient, runTool)
        break
      case 'check-my-subscriptions':
        registerCheckMySubscriptions(server, apiKeyClient, getClient, runTool)
        break
    }
    const client = new Client({ name: 'channel-test', version: '1.0.0' })
    const pair = InMemoryTransport.createLinkedPair()
    try {
      await Promise.all([client.connect(pair[0]), server.connect(pair[1])])
      const { tools } = await client.listTools()
      expect(tools).toMatchObject([
        {
          name,
          annotations: { readOnlyHint: true },
          inputSchema: { additionalProperties: false },
          outputSchema: { type: 'object' },
        },
      ])
      expectMcpErrorContaining(
        await client.callTool({ name, arguments: invalid }),
        'Input validation error:',
      )
      expect(runTool).not.toHaveBeenCalled()
      expect(getClient).not.toHaveBeenCalled()
      expect(fixture.requests).toHaveLength(0)
      const result = await client.callTool({ name, arguments: valid })
      expect(result).toMatchObject({ isError: false, structuredContent: body })
      expect(result.content).toEqual([
        { type: 'text', text: JSON.stringify(result.structuredContent) },
      ])
      expect(runTool).toHaveBeenCalledExactlyOnceWith(
        name,
        expect.any(AbortSignal),
        expect.any(Function),
      )
      if (name === 'get-channel-info') {
        expect(getClient).not.toHaveBeenCalled()
        expect(confirm).not.toHaveBeenCalled()
      } else {
        expect(getClient).toHaveBeenCalledExactlyOnceWith('read', runTool.mock.calls[0]![1])
        expect(confirm).toHaveBeenCalledOnce()
      }
      expect(fixture.headers).toEqual(headers)
      expect(fixture.requests.map(({ url }) => url.searchParams.get('key'))).toEqual(
        headers.map((header) => (header ? null : YTF.API_KEY.DUMMY)),
      )
    } finally {
      await Promise.all([client.close(), server.close()])
      await runner.waitForTools()
    }
  })
})
