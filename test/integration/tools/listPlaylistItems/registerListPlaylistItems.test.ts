import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type { GetActiveChannelClient } from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerListPlaylistItems } from '#src/tools/listPlaylistItems/registerListPlaylistItems'
import { listPlaylistItemsOutputSchema } from '#src/tools/listPlaylistItems/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import * as playlistPages from '#src/youtubeDataApi/playlists/fetchPlaylistPages'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerListPlaylistItemsSuite } from '#test/cases/integration/tools/listPlaylistItems/registerListPlaylistItems'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerListPlaylistItemsSuite.cases
const name = 'list-playlist-items'
const playlistId = 'PL-123'
const sendToGoogle = vi.fn<typeof fetch>()
const apiKeyClient = youtube({
  version: 'v3',
  auth: YTF.API_KEY.DUMMY,
  fetchImplementation: sendToGoogle,
})
const auth = new OAuth2Client({
  credentials: { access_token: 'test-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = sendToGoogle
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const confirmStillActive = vi.fn(() => Promise.resolve(success(undefined)))
const fetchPage = vi.spyOn(playlistPages, 'fetchPlaylistItemsPage')
const runTool = vi.fn<RunTool>()
const empty = { items: [], nextPageToken: null }
let runner: ToolRunner
let server: McpServer
let client: Client

/**
 * @param httpStatus - Status returned by the Google HTTP fixture.
 * @param reason - Google error reason included alongside a private diagnostic.
 * @returns A fresh response with a readable JSON body.
 */
const googleError = (httpStatus: number, reason: string) =>
  Response.json(
    { error: { message: 'private-playlist-response', errors: [{ reason }] } },
    { status: httpStatus },
  )

/**
 * @param pageSize - Number of rows requested on each page.
 * @param expected - Page token and credentials expected for each HTTP request, in arrival order.
 * @returns No value.
 * @throws If the request count, playlist, page settings or credentials differ.
 */
const expectRequests = (
  pageSize: number,
  expected: readonly (readonly [string | null, 'api-key' | 'oauth'])[],
): void => {
  expect(sendToGoogle).toHaveBeenCalledTimes(expected.length)
  for (const [index, [pageToken, method]] of expected.entries()) {
    const call = sendToGoogle.mock.calls[index]
    assert(call !== undefined)
    const [input, options] = call
    const url = new URL(input instanceof Request ? input.url : input)
    expect(url.pathname).toBe('/youtube/v3/playlistItems')
    expect(url.searchParams.get('playlistId')).toBe(playlistId)
    expect(url.searchParams.get('maxResults')).toBe(String(pageSize))
    expect(url.searchParams.get('pageToken')).toBe(pageToken)
    expect(url.searchParams.get('key')).toBe(method === 'api-key' ? YTF.API_KEY.DUMMY : null)
    expect(new Headers(options?.headers).get('authorization')).toBe(
      method === 'oauth' ? 'Bearer test-token' : null,
    )
  }
}

beforeEach(async () => {
  vi.resetAllMocks()
  getActiveChannelClient.mockResolvedValue(
    success({
      channelId: 'channel-a',
      youtubeClient,
      confirmStillActive,
    }),
  )
  fetchPage.mockResolvedValue(success(empty))
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'playlist-items-registration-test', version: '1.0.0' })
  registerListPlaylistItems(server, apiKeyClient, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerListPlaylistItems', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    expect(tool).toMatchObject({
      name,
      title: 'List YouTube playlist items',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['playlist'], not: { required: ['pageSize', 'match'] } },
        properties: {
          playlist: { type: 'string' },
          pageSize: { type: 'integer', minimum: 1, maximum: 50 },
          cursor: { type: 'string' },
          match: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string' } },
        },
      },
      outputSchema: {
        type: 'object',
        anyOf: [
          {
            required: ['playlistId', 'items', 'nextCursor'],
            additionalProperties: false,
            properties: {
              playlistId: { type: 'string' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['videoId', 'title', 'playlistItemId', 'playlistPosition'],
                },
              },
            },
          },
          {
            required: ['playlistId', 'items', 'nextCursor', 'inputErrors'],
            additionalProperties: false,
            properties: {
              items: {
                type: 'array',
                items: {
                  properties: {
                    videoId: { type: 'string' },
                    playlistItemId: { type: 'string', minLength: 1 },
                    playlistPosition: { type: 'integer', exclusiveMinimum: 0 },
                  },
                },
              },
              nextCursor: { type: 'null' },
              inputErrors: {
                type: 'array',
                items: {
                  required: ['input', 'error'],
                  properties: { error: { required: ['code', 'message'] } },
                },
              },
            },
          },
        ],
      },
    })
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual([
      'cursor',
      'match',
      'pageSize',
      'playlist',
    ])
    expect(tool?.description).toContain('playlist order')
    expect(tool?.description).toContain('Public playlists can be read without Google login')
    expect(tool?.description).toContain('inaccessible or not found on the first page')
    expect(tool?.description).toContain('tries that page once with the selected YouTube channel')
    expect(tool?.description).toContain('Later pages use the same authentication method')
    expect(tool?.description).toContain('playlist ID or supported YouTube playlist page URL')
    expect(tool?.description).toContain('only the previous nextCursor')
    expect(tool?.description).toContain('nextCursor is null')
    expect(tool?.description).toContain('1 to 10 video IDs or URLs')
    expect(tool?.description).toContain('inputErrors for invalid video references')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.pages, {
      id: playlistId,
      url: `https://www.youtube.com/playlist?list=${playlistId}&si=share`,
    }),
  )('$name', async ({ data: playlist }) => {
    const video = { videoId: YTF.VIDEO_ID.DEFAULT, title: 'Example' }
    const firstRows = [
      { ...video, playlistItemId: 'item.C_12-xy', playlistPosition: 1 },
      { videoId: null, title: 'Title only', playlistItemId: null, playlistPosition: 2 },
      { ...video, playlistItemId: 'item-B', playlistPosition: null },
    ]
    const lastRows = [{ videoId: null, title: null, playlistItemId: null, playlistPosition: null }]
    fetchPage.mockReset()
    const snippet = { title: video.title, resourceId: { videoId: video.videoId } }
    sendToGoogle
      .mockResolvedValueOnce(
        Response.json({
          items: [
            { id: 'item.C_12-xy', snippet: { ...snippet, position: 0 } },
            { snippet: { title: 'Title only', position: 1 } },
            { id: 'item-B', snippet },
          ],
          nextPageToken: 'next-page',
        }),
      )
      .mockResolvedValueOnce(Response.json({ items: [{}] }))

    const first = await client.callTool({ name, arguments: { playlist, pageSize: 3 } })
    const firstPage = listPlaylistItemsOutputSchema.parse(first.structuredContent)
    assert(typeof firstPage.nextCursor === 'string')
    expect(first.structuredContent).toStrictEqual({
      playlistId,
      items: firstRows,
      nextCursor: firstPage.nextCursor,
    })
    expect(first.isError).toBe(false)
    expect(first.content).toStrictEqual([
      { type: 'text', text: JSON.stringify(first.structuredContent) },
    ])
    const last = await client.callTool({ name, arguments: { cursor: firstPage.nextCursor } })
    const lastPage = { playlistId, items: lastRows, nextCursor: null }
    expect(last.structuredContent).toStrictEqual(lastPage)
    expect(last.isError).toBe(false)
    expect(last.content).toStrictEqual([
      { type: 'text', text: JSON.stringify(last.structuredContent) },
    ])
    expect(runTool).toHaveBeenCalledTimes(2)
    for (const [index, [toolName, signal]] of runTool.mock.calls.entries()) {
      expect(toolName).toBe(name)
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(fetchPage.mock.calls[index]?.[1]).toBe(apiKeyClient)
      expect(fetchPage.mock.calls[index]?.[2]).toBe('api-key')
      expect(fetchPage.mock.calls[index]?.[3]).toBe(signal)
    }
    expectRequests(3, [
      [null, 'api-key'],
      ['next-page', 'api-key'],
    ])
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.oauthFallback, {
      denied: { status: 403, reason: 'playlistItemsNotAccessible' },
      missing: { status: 404, reason: 'playlistNotFound' },
    }),
  )('$name', async ({ data: { status, reason } }) => {
    fetchPage.mockReset()
    sendToGoogle
      .mockResolvedValueOnce(googleError(status, reason))
      .mockResolvedValueOnce(
        Response.json({
          items: [{ snippet: { title: 'Private video' } }],
          nextPageToken: 'next-page',
        }),
      )
      .mockResolvedValueOnce(Response.json({ items: [] }))

    const first = await client.callTool({ name, arguments: { playlist: playlistId, pageSize: 3 } })
    const page = listPlaylistItemsOutputSchema.parse(first.structuredContent)
    assert(typeof page.nextCursor === 'string')
    expect(page.items).toEqual([
      { videoId: null, title: 'Private video', playlistItemId: null, playlistPosition: null },
    ])
    expectRequests(3, [
      [null, 'api-key'],
      [null, 'oauth'],
    ])
    expect(getActiveChannelClient).toHaveBeenCalledTimes(1)
    expect(confirmStillActive).toHaveBeenCalledTimes(1)

    const last = await client.callTool({ name, arguments: { cursor: page.nextCursor } })
    expect(last).toMatchObject({
      isError: false,
      structuredContent: { playlistId, items: [], nextCursor: null },
    })
    expectRequests(3, [
      [null, 'api-key'],
      [null, 'oauth'],
      ['next-page', 'oauth'],
    ])
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
    expect(confirmStillActive).toHaveBeenCalledTimes(2)
  })

  it.each(
    caseRows(cases.cursorAuthentication, {
      apiKey: { channelId: null, method: 'api-key', channelReads: 0 },
      legacyOAuth: {
        channelId: 'channel-a',
        method: 'oauth',
        channelReads: 2,
      },
    } as const),
  )('$name', async ({ data: { channelId, method, channelReads } }) => {
    // Use the v1.0.0 field order independently of the current cursor encoder.
    const payload = {
      version: 1,
      channelId,
      pageSize: 3,
      pageToken: 'page-2',
      tool: name,
      playlistId,
    }
    const cursor = Buffer.from(JSON.stringify(payload)).toString('base64url')
    fetchPage.mockReset()
    sendToGoogle
      .mockResolvedValueOnce(
        Response.json({ items: [{ snippet: { title: 'Second page' } }], nextPageToken: 'page-3' }),
      )
      .mockResolvedValueOnce(Response.json({ items: [] }))

    const second = await client.callTool({ name, arguments: { cursor } })
    const page = listPlaylistItemsOutputSchema.parse(second.structuredContent)
    assert(typeof page.nextCursor === 'string')
    expect(page).toStrictEqual({
      playlistId,
      items: [
        { videoId: null, title: 'Second page', playlistItemId: null, playlistPosition: null },
      ],
      nextCursor: Buffer.from(JSON.stringify({ ...payload, pageToken: 'page-3' })).toString(
        'base64url',
      ),
    })
    const last = await client.callTool({ name, arguments: { cursor: page.nextCursor } })
    expect(last).toMatchObject({
      isError: false,
      structuredContent: { playlistId, items: [], nextCursor: null },
    })

    expectRequests(3, [
      ['page-2', method],
      ['page-3', method],
    ])
    expect(getActiveChannelClient).toHaveBeenCalledTimes(channelReads)
    expect(confirmStillActive).toHaveBeenCalledTimes(channelReads)
  })

  it.each(
    caseRows(cases.invalidInput, {
      missing: {},
      sizeAlone: { pageSize: 2 },
      playlistAndCursor: { playlist: playlistId, cursor: 'previous-page' },
      sizeAndCursor: { pageSize: 2, cursor: 'previous-page' },
      size: { playlist: playlistId, pageSize: 51 },
      extra: { playlist: playlistId, channelId: 'channel-a' },
      matchOnly: { match: [YTF.VIDEO_ID.DEFAULT] },
      emptyMatch: { playlist: playlistId, match: [] },
      longMatch: {
        playlist: playlistId,
        match: Array.from({ length: 11 }, () => YTF.VIDEO_ID.DEFAULT),
      },
      scalarMatch: { playlist: playlistId, match: YTF.VIDEO_ID.DEFAULT },
      invalidMatchElement: { playlist: playlistId, match: [YTF.VIDEO_ID.DEFAULT, 1] },
      matchAndSize: { playlist: playlistId, match: [YTF.VIDEO_ID.DEFAULT], pageSize: 1 },
      matchAndCursor: { cursor: 'previous-page', match: [YTF.VIDEO_ID.DEFAULT] },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.matchPrivate), async () => {
    const firstVideo = YTF.VIDEO_ID.DEFAULT
    const secondVideo = '01234567890'
    sendToGoogle
      .mockResolvedValueOnce(googleError(403, 'playlistItemsNotAccessible'))
      .mockResolvedValueOnce(
        Response.json({
          items: [
            {
              id: 'item-two',
              snippet: {
                playlistId,
                position: 1,
                resourceId: { kind: 'youtube#video', videoId: firstVideo },
              },
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          items: [
            {
              id: 'item-one',
              snippet: {
                playlistId,
                position: 0,
                resourceId: { kind: 'youtube#video', videoId: secondVideo },
              },
            },
          ],
        }),
      )
    const response = await client.callTool({
      name,
      arguments: {
        playlist: playlistId,
        match: ['https://youtu.be/' + firstVideo, 'abc', secondVideo, firstVideo],
      },
    })
    expect(response.structuredContent).toStrictEqual({
      playlistId,
      items: [
        { playlistItemId: 'item-one', playlistPosition: 1, videoId: secondVideo, title: null },
        { playlistItemId: 'item-two', playlistPosition: 2, videoId: firstVideo, title: null },
      ],
      nextCursor: null,
      inputErrors: [
        {
          input: 'abc',
          error: {
            code: 2001,
            message: 'Expected a YouTube video URL or an 11-character video ID.',
          },
        },
      ],
    })
    expect(response.isError).toBe(false)
    expect(response.content).toStrictEqual([
      { type: 'text', text: JSON.stringify(response.structuredContent) },
    ])
    expectRequests(50, [
      [null, 'api-key'],
      [null, 'oauth'],
      [null, 'oauth'],
    ])
    expect(getActiveChannelClient).toHaveBeenCalledExactlyOnceWith('read', expect.any(AbortSignal))
    expect(confirmStillActive).toHaveBeenCalledTimes(1)
  })

  it.each(
    caseRows(cases.matchEmpty, {
      allInvalid: { match: ['abc'], lookups: 0, invalid: true },
      mixed: { match: ['abc', YTF.VIDEO_ID.DEFAULT], lookups: 1, invalid: true },
      valid: {
        match: Array.from({ length: 10 }, () => YTF.VIDEO_ID.DEFAULT),
        lookups: 1,
        invalid: false,
      },
    }),
  )('$name', async ({ data: { match, lookups, invalid } }) => {
    sendToGoogle.mockResolvedValueOnce(Response.json({ items: [] }))
    const response = await client.callTool({ name, arguments: { playlist: playlistId, match } })
    expect(response.structuredContent).toStrictEqual({
      playlistId,
      items: [],
      nextCursor: null,
      inputErrors: invalid
        ? [
            {
              input: 'abc',
              error: {
                code: 2001,
                message: 'Expected a YouTube video URL or an 11-character video ID.',
              },
            },
          ]
        : [],
    })
    expect(response.isError).toBe(false)
    expect(response.content).toStrictEqual([
      { type: 'text', text: JSON.stringify(response.structuredContent) },
    ])
    expect(sendToGoogle).toHaveBeenCalledTimes(lookups)
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.matchInterrupted), async () => {
    const videoId = YTF.VIDEO_ID.DEFAULT
    sendToGoogle
      .mockResolvedValueOnce(
        Response.json({
          items: [
            {
              id: 'item-one',
              snippet: { playlistId, position: 0, resourceId: { kind: 'youtube#video', videoId } },
            },
          ],
          nextPageToken: 'next-page',
        }),
      )
      .mockRejectedValueOnce(new TypeError('Connection lost'))
    const response = await client.callTool({
      name,
      arguments: { playlist: playlistId, match: [videoId] },
    })
    expectMcpErrorContaining(response, '[3002]')
    expectRequests(50, [
      [null, 'api-key'],
      ['next-page', 'api-key'],
    ])
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.matchInvalidPlaylist), async () => {
    const response = await client.callTool({
      name,
      arguments: { playlist: 'not a playlist', match: ['abc'] },
    })
    expectMcpErrorContaining(response, '[2007]')
    expect(sendToGoogle).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.reconnect), async () => {
    fetchPage.mockReset()
    sendToGoogle
      .mockResolvedValueOnce(googleError(403, 'playlistItemsNotAccessible'))
      .mockResolvedValueOnce(googleError(403, 'playlistItemsNotAccessible'))
      .mockResolvedValueOnce(Response.json({ items: [] }))
    getActiveChannelClient.mockResolvedValueOnce(
      failure(EN.AUTH_CONNECTION_REQUIRED, {
        params: { loginCommand: 'auth login --client-file <path>' },
      }),
    )
    const request = { name, arguments: { playlist: playlistId } }
    const failed = await client.callTool(request)
    expectMcpErrorContaining(
      failed,
      'Run youtube-mcp-server auth login --client-file <path>. [3201]',
    )
    expectRequests(50, [[null, 'api-key']])
    const retried = await client.callTool(request)
    expect(retried).toMatchObject({
      isError: false,
      structuredContent: { playlistId, items: [], nextCursor: null },
    })
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
    expectRequests(50, [
      [null, 'api-key'],
      [null, 'api-key'],
      [null, 'oauth'],
    ])
  })

  it.each(
    caseRows(cases.keyFailure, {
      forbidden: { status: 403, reason: 'forbidden', code: 3009 },
      genericNotFound: { status: 404, reason: 'notFound', code: 3003 },
      quota: { status: 403, reason: 'quotaExceeded', code: 3007 },
      invalidKey: { status: 400, reason: 'keyInvalid', code: 3008 },
    }),
  )('$name', async ({ data: { status, reason, code } }) => {
    fetchPage.mockReset()
    sendToGoogle.mockResolvedValueOnce(googleError(status, reason))

    const result = await client.callTool({ name, arguments: { playlist: playlistId } })
    expectMcpErrorContaining(result, `[${code}]`)
    expectRequests(50, [[null, 'api-key']])
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(confirmStillActive).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.unavailable, {
      accessDenied: {
        httpStatus: 403,
        googleReason: 'playlistItemsNotAccessible',
        reason: 'access-denied',
        retries: true,
      },
      notFound: {
        httpStatus: 404,
        googleReason: 'playlistNotFound',
        reason: 'not-found',
        retries: true,
      },
      unsupported: {
        httpStatus: 403,
        googleReason: 'watchLaterNotAccessible',
        reason: 'unsupported',
        retries: false,
      },
    }),
  )('$name', async ({ data: { httpStatus, googleReason, reason, retries } }) => {
    // Run the real page fetch and provide the error at the SDK's HTTP boundary.
    fetchPage.mockReset()
    sendToGoogle.mockResolvedValueOnce(googleError(httpStatus, googleReason))
    if (retries) {
      sendToGoogle.mockResolvedValueOnce(googleError(httpStatus, googleReason))
    }
    const response = await client.callTool({ name, arguments: { playlist: playlistId } })

    expectRequests(
      50,
      retries
        ? [
            [null, 'api-key'],
            [null, 'oauth'],
          ]
        : [[null, 'api-key']],
    )
    expect(getActiveChannelClient).toHaveBeenCalledTimes(retries ? 1 : 0)
    expect(confirmStillActive).not.toHaveBeenCalled()
    expect(vi.mocked(logger.info).mock.lastCall?.[1]).toMatchObject({
      outcome: 'failure',
      error: { name: EN.PLAYLIST_UNAVAILABLE, code: 3206, params: { httpStatus, reason } },
    })
    expect(response).toStrictEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: 'The requested playlist is unavailable. Check the playlist ID or URL and the selected YouTube channel. [3206]',
        },
      ],
    })
  })

  it(caseTitle(cases.invalidOutput), async () => {
    const item = {
      videoId: null,
      title: null,
      playlistItemId: null,
      playlistPosition: null,
      playlistId,
    }
    fetchPage.mockResolvedValueOnce(success({ items: [item], nextPageToken: null }))
    const response = await client.callTool({ name, arguments: { playlist: playlistId } })
    expectMcpErrorContaining(response, 'Output validation error:')
  })

  it(caseTitle(cases.cancellation), async () => {
    let finish!: () => void
    const pendingFetch = new Promise<void>((resolve) => {
      finish = resolve
    })
    const started = new Promise<AbortSignal>((resolve) => {
      fetchPage.mockImplementationOnce(async (_request, _client, _authMethod, signal) => {
        resolve(signal)
        await pendingFetch
        return success(empty)
      })
    })
    const controller = new AbortController()
    const pending = client.callTool(
      { name, arguments: { playlist: playlistId } },
      { signal: controller.signal },
    )
    const rejected = expect(pending).rejects.toBeDefined()
    try {
      const signal = await started
      expect(runTool.mock.calls[0]?.[1]).toBe(signal)
      expect(fetchPage.mock.calls[0]?.[2]).toBe('api-key')
      expect(getActiveChannelClient).not.toHaveBeenCalled()
      expect(signal.aborted).toBe(false)
      controller.abort()
      await rejected
      await vi.waitFor(() => expect(signal.aborted).toBe(true))
    } finally {
      finish()
    }
  })
})
