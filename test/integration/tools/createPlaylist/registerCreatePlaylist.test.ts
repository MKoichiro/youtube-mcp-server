import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { ERROR_NAMES as EN } from '#src/errors/index'
import { failure, success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { registerCreatePlaylist } from '#src/tools/createPlaylist/registerCreatePlaylist'
import type { CreatePlaylistResult } from '#src/tools/createPlaylist/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { caseTitle } from '#test/cases/helpers'
import { registerCreatePlaylistSuite } from '#test/cases/integration/tools/createPlaylist/registerCreatePlaylist'
import { expectMcpErrorContaining, type McpToolResultLike } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerCreatePlaylistSuite.cases
const name = 'create-playlist'
const sendToGoogle = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = sendToGoogle
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const activeChannel = success({ channelId: 'channel-a', youtubeClient, confirmStillActive })
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let server: McpServer
let client: Client

/**
 * Checks the public fields and their single JSON text representation as received by the MCP client.
 *
 * @param response - Result received from the registered tool.
 * @param expected - Public creation result expected for this request.
 * @returns No value.
 */
const expectCreationResult = (
  response: McpToolResultLike,
  expected: CreatePlaylistResult,
): void => {
  expect(response.isError).toBe(expected.status !== 'created')
  expect(response.structuredContent).toStrictEqual(expected)
  expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(expected) }])
}

beforeEach(async () => {
  vi.resetAllMocks()
  confirmStillActive.mockResolvedValue(success(undefined))
  getActiveChannelClient.mockResolvedValue(
    failure(EN.AUTH_CONNECTION_REQUIRED, {
      params: { loginCommand: 'auth login --client-file <path>' },
    }),
  )
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'create-playlist-registration-test', version: '1.0.0' })
  registerCreatePlaylist(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerCreatePlaylist', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    const required = ['status', 'playlistId', 'playlistUrl', 'error']
    expect(tool).toMatchObject({
      name,
      title: 'Create a YouTube playlist',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['title'],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          privacyStatus: { enum: ['private', 'unlisted', 'public'], default: 'private' },
        },
      },
      outputSchema: {
        type: 'object',
        oneOf: [
          {
            type: 'object',
            additionalProperties: false,
            required,
            properties: {
              status: { const: 'created' },
              playlistId: { type: 'string' },
              playlistUrl: { type: 'string' },
              error: { type: 'null' },
            },
          },
          {
            type: 'object',
            additionalProperties: false,
            required,
            properties: {
              status: { enum: ['notExecuted', 'failed', 'unconfirmed'] },
              playlistId: { type: 'null' },
              playlistUrl: { type: 'null' },
              error: {
                type: 'object',
                additionalProperties: false,
                required: ['code', 'message'],
                properties: { code: { type: 'integer' }, message: { type: 'string' } },
              },
            },
          },
        ],
      },
    })
    expect(tool?.description).toContain('selected YouTube channel')
    expect(tool?.description).toContain('The default is private.')
    expect(tool?.description).toContain(
      'Repeated calls can create separate playlists with the same title.',
    )
    expect(tool?.description).toContain(
      'If the status is unconfirmed, check list-my-playlists before trying again.',
    )
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.created), async () => {
    const title = ' Review '
    getActiveChannelClient.mockResolvedValue(activeChannel)
    sendToGoogle
      .mockResolvedValueOnce(Response.json({ id: 'PL_first' }))
      .mockResolvedValueOnce(Response.json({ id: 'PL_second' }))

    const first = await client.callTool({ name, arguments: { title } })
    expectCreationResult(first, {
      status: 'created',
      playlistId: 'PL_first',
      playlistUrl: 'https://www.youtube.com/playlist?list=PL_first',
      error: null,
    })
    const second = await client.callTool({
      name,
      arguments: { title, description: ' Watch again ', privacyStatus: 'unlisted' },
    })
    expectCreationResult(second, {
      status: 'created',
      playlistId: 'PL_second',
      playlistUrl: 'https://www.youtube.com/playlist?list=PL_second',
      error: null,
    })
    expect(runTool).toHaveBeenCalledTimes(2)
    expect(getActiveChannelClient).toHaveBeenCalledTimes(2)
    for (const [index, [toolName, signal]] of runTool.mock.calls.entries()) {
      expect(toolName).toBe(name)
      expect(signal).toBeInstanceOf(AbortSignal)
      expect(getActiveChannelClient.mock.calls[index]).toEqual(['write', signal])
    }
    expect(confirmStillActive).toHaveBeenCalledTimes(2)
    const bodies = sendToGoogle.mock.calls.map(([input, options]) => {
      const url = new URL(input instanceof Request ? input.url : input)
      expect(url.pathname).toBe('/youtube/v3/playlists')
      expect(url.searchParams.getAll('part')).toEqual(['snippet', 'status'])
      expect(options?.method).toBe('POST')
      assert(typeof options?.body === 'string')
      return JSON.parse(options.body) as unknown
    })
    expect(bodies).toStrictEqual([
      { snippet: { title }, status: { privacyStatus: 'private' } },
      { snippet: { title, description: ' Watch again ' }, status: { privacyStatus: 'unlisted' } },
    ])
  })

  it(caseTitle(cases.invalidInput), async () => {
    for (const input of [
      {},
      { title: '  ' },
      { title: 'Review', privacyStatus: 'invalid' },
      { title: 'Review', description: 42 },
      { title: 'Review', unknown: true },
    ]) {
      const response = await client.callTool({ name, arguments: input })
      expectMcpErrorContaining(response, 'Input validation error:')
    }
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.notExecuted), async () => {
    const offline = await client.callTool({ name, arguments: { title: 'Review' } })
    expectCreationResult(offline, {
      status: 'notExecuted',
      playlistId: null,
      playlistUrl: null,
      error: {
        code: 3201,
        message:
          'Google connection required. Run youtube-mcp-server auth login --client-file <path>.',
      },
    })
    expect(confirmStillActive).not.toHaveBeenCalled()

    getActiveChannelClient.mockResolvedValue(activeChannel)
    const changed = failure(EN.AUTH_REGISTRATION_CHANGED)
    confirmStillActive.mockResolvedValueOnce(changed)
    const stale = await client.callTool({ name, arguments: { title: 'Review' } })
    expectCreationResult(stale, {
      status: 'notExecuted',
      playlistId: null,
      playlistUrl: null,
      error: { code: 3210, message: changed.error.message },
    })
    expect(confirmStillActive).toHaveBeenCalledOnce()
    expect(sendToGoogle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.failed), async () => {
    getActiveChannelClient.mockResolvedValue(activeChannel)
    sendToGoogle.mockResolvedValueOnce(
      Response.json(
        {
          error: {
            message: 'private upstream detail',
            errors: [{ reason: 'playlistTitleRequired' }],
          },
        },
        { status: 400 },
      ),
    )
    const response = await client.callTool({ name, arguments: { title: 'Review' } })
    expectCreationResult(response, {
      status: 'failed',
      playlistId: null,
      playlistUrl: null,
      error: {
        code: 3303,
        message:
          'YouTube rejected playlist creation (title required). Check the playlist details and channel limits.',
      },
    })
    expect(sendToGoogle).toHaveBeenCalledOnce()
  })

  it(caseTitle(cases.unconfirmed), async () => {
    getActiveChannelClient.mockResolvedValue(activeChannel)
    sendToGoogle
      .mockRejectedValueOnce(new Error('private transport failure'))
      .mockResolvedValueOnce(new Response('{', { status: 200 }))
    const expected = {
      status: 'unconfirmed',
      playlistId: null,
      playlistUrl: null,
      error: {
        code: 3304,
        message:
          'The write may have taken effect. Check your playlists on YouTube before deciding whether to try again.',
      },
    } as const
    const lost = await client.callTool({ name, arguments: { title: 'Review' } })
    expectCreationResult(lost, expected)
    expect(sendToGoogle).toHaveBeenCalledOnce()

    const unreadable = await client.callTool({ name, arguments: { title: 'Review' } })
    expectCreationResult(unreadable, expected)
    expect(sendToGoogle).toHaveBeenCalledTimes(2)
  })
})
