import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import { success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { registerSearchYoutube } from '#src/tools/searchYoutube/registerSearchYoutube'
import { searchYoutubeOutputSchema } from '#src/tools/searchYoutube/schema/structuredContentSchema'
import { fetchChannelIdForHandle } from '#src/youtubeDataApi/channels/fetchChannelIdForHandle'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { fetchSearchPage } from '#src/youtubeDataApi/search/fetchSearchPage'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerSearchYoutubeSuite } from '#test/cases/integration/tools/searchYoutube/registerSearchYoutube'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/youtubeDataApi/channels/fetchChannelIdForHandle')
vi.mock('#src/youtubeDataApi/search/fetchSearchPage')

const cases = registerSearchYoutubeSuite.cases
const name = 'search-youtube'
const channelId = 'UCabcdefghijklmnopqrstuv'
const apiKeyClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const lookup = vi.mocked(fetchChannelIdForHandle)
const fetchPage = vi.mocked(fetchSearchPage)
const runTool = vi.fn<RunTool>()
const emptyPage = {
  items: [],
  regionCode: 'JP',
  pageInfo: { totalResults: 0, resultsPerPage: 0 },
}
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  vi.resetAllMocks()
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'search-registration-test', version: '1.0.0' })
  registerSearchYoutube(server, apiKeyClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerSearchYoutube', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    expect(tools[0]).toMatchObject({
      name,
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          q: { type: 'string' },
          channel: { type: 'string' },
          types: { type: 'array', items: { enum: ['video', 'channel', 'playlist'] } },
          pageSize: { type: 'integer', minimum: 1, maximum: 50 },
          cursor: { type: 'string' },
        },
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
      },
      outputSchema: {
        type: 'object',
        required: ['items', 'regionCode', 'pageInfo', 'nextCursor'],
        properties: {
          items: { type: 'array' },
          pageInfo: { type: 'object', required: ['totalResults', 'resultsPerPage'] },
        },
      },
    })
    expect(Object.keys(tools[0]!.inputSchema.properties ?? {})).toHaveLength(26)
    expect(tools[0]?.description).toContain('without Google login')
    expect(tools[0]?.description).toContain('get-video-info')
    expect(runTool).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.pages), async () => {
    lookup.mockResolvedValueOnce(success(channelId))
    fetchPage
      .mockResolvedValueOnce(success({ ...emptyPage, nextPageToken: 'next' }))
      .mockResolvedValueOnce(success({ ...emptyPage, nextPageToken: null }))

    const first = await client.callTool({
      name,
      arguments: { channel: '@study', pageSize: 2, videoCaption: 'closedCaption' },
    })
    const { nextCursor } = searchYoutubeOutputSchema.parse(first.structuredContent)
    assert(nextCursor !== null)
    const last = await client.callTool({ name, arguments: { cursor: nextCursor } })
    for (const [result, cursor] of [
      [first, nextCursor],
      [last, null],
    ] as const) {
      const page = { ...emptyPage, nextCursor: cursor }
      expect(result).toMatchObject({
        isError: false,
        structuredContent: page,
        content: [{ type: 'text', text: JSON.stringify(page) }],
      })
    }
    expect(runTool).toHaveBeenCalledTimes(2)
    for (const [toolName, signal] of runTool.mock.calls) {
      expect(toolName).toBe(name)
      expect(signal).toBeInstanceOf(AbortSignal)
    }
    const firstSignal = runTool.mock.calls[0]![1]
    const lastSignal = runTool.mock.calls[1]![1]
    const conditions = { channelId, type: ['video'], videoCaption: 'closedCaption' }
    expect(lookup).toHaveBeenCalledExactlyOnceWith('@study', apiKeyClient, 'api-key', firstSignal)
    expect(fetchPage.mock.calls).toStrictEqual([
      [{ conditions, pageSize: 2 }, apiKeyClient, firstSignal],
      [{ conditions, pageSize: 2, pageToken: 'next' }, apiKeyClient, lastSignal],
    ])
  })

  it.each(
    caseRows(cases.invalidInput, {
      scalar: { types: 'video' },
      extra: { q: 'study', forMine: true },
      size: { q: 'study', pageSize: 51 },
      mixed: { cursor: 'previous-page', channel: '@study' },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    const message = expectMcpErrorContaining(response, 'Input validation error:')
    expect(message).not.toMatch(/\[\d{4}\]/)
    expect(runTool).not.toHaveBeenCalled()
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidSearch, {
      empty: { input: {}, code: 2014 },
      sizeOnly: { input: { pageSize: 10 }, code: 2014 },
      conflict: {
        input: { channel: '@study', types: ['channel'], videoCaption: 'closedCaption' },
        code: 2014,
      },
      broken: { input: { cursor: 'broken!' }, code: 2015 },
      emptyCursor: { input: { cursor: '' }, code: 2015 },
    }),
  )('$name', async ({ data: { input, code } }) => {
    const response = await client.callTool({ name, arguments: input })
    const message = expectMcpErrorContaining(response, `[${code}]`)
    expect(message).not.toMatch(/@study|broken!/)
    expect(runTool).toHaveBeenCalledTimes(1)
    expect(lookup).not.toHaveBeenCalled()
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.invalidOutput), async () => {
    fetchPage.mockResolvedValueOnce(
      success({
        ...emptyPage,
        pageInfo: { totalResults: -1, resultsPerPage: 0 },
        nextPageToken: null,
      }),
    )
    const response = await client.callTool({ name, arguments: { order: 'date' } })
    expectMcpErrorContaining(response, 'Output validation error:')
  })

  it(caseTitle(cases.cancellation), async () => {
    let finish!: () => void
    const pendingLookup = new Promise<void>((resolve) => {
      finish = resolve
    })
    const started = new Promise<AbortSignal>((resolve) => {
      lookup.mockImplementationOnce(async (_handle, _client, _authMethod, signal) => {
        resolve(signal)
        await pendingLookup
        return success(channelId)
      })
    })
    const controller = new AbortController()
    const pending = client.callTool(
      { name, arguments: { channel: '@study' } },
      { signal: controller.signal },
    )
    const rejected = expect(pending).rejects.toBeDefined()
    try {
      const signal = await started
      expect(runTool.mock.calls[0]?.[1]).toBe(signal)
      expect(signal.aborted).toBe(false)
      controller.abort()
      await rejected
      await vi.waitFor(() => expect(signal.aborted).toBe(true))
    } finally {
      finish()
    }
    await runner.waitForTools()
    expect(fetchPage).not.toHaveBeenCalled()
  })
})
