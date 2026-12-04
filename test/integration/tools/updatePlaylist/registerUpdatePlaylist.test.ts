import { youtube } from '@googleapis/youtube'
import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { DEFAULT_UNIVERSE, OAuth2Client } from 'google-auth-library'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'

import type {
  ActiveChannelClient,
  GetActiveChannelClient,
} from '#src/auth/channelAccess/createActiveChannelClientProvider'
import { success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { registerUpdatePlaylist } from '#src/tools/updatePlaylist/registerUpdatePlaylist'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerUpdatePlaylistSuite } from '#test/cases/integration/tools/updatePlaylist/registerUpdatePlaylist'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = registerUpdatePlaylistSuite.cases
const name = 'update-playlist'
const playlistId = 'PLstudy'
const playlist = 'https://www.youtube.com/playlist?list=PLstudy'
const edit = { playlist, description: '' }
const snippet = { title: 'Study', description: 'Notes' }
const updatedResource = { id: playlistId, snippet: { ...snippet, description: '' } }
const send = vi.fn<typeof fetch>()
const auth = new OAuth2Client({
  credentials: { access_token: 'example-token' },
  useAuthRequestParameters: false,
})
auth.transporter.defaults.fetchImplementation = send
const youtubeClient = youtube({ version: 'v3', auth, universeDomain: DEFAULT_UNIVERSE })
const confirmStillActive = vi.fn<ActiveChannelClient['confirmStillActive']>()
const getActiveChannelClient = vi.fn<GetActiveChannelClient>()
const runTool = vi.fn<RunTool>()
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  vi.resetAllMocks()
  confirmStillActive.mockResolvedValue(success(undefined))
  getActiveChannelClient.mockResolvedValue(
    success({ channelId: 'channel-a', youtubeClient, confirmStillActive }),
  )
  runner = createToolRunner()
  runTool.mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'update-playlist-registration-test', version: '1.0.0' })
  registerUpdatePlaylist(server, getActiveChannelClient, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

/**
 * @param reply - YouTube's response to the single update request.
 * @returns No value.
 */
const prepareUpdate = (reply: Response): void => {
  send
    .mockResolvedValueOnce(Response.json({ items: [{ id: playlistId }] }))
    .mockResolvedValueOnce(Response.json({ items: [{ id: playlistId, etag: 'v1', snippet }] }))
    .mockResolvedValueOnce(reply)
}

describe('registerUpdatePlaylist', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    const required = ['playlistId', 'status', 'error']
    expect(tool).toMatchObject({
      name,
      title: 'Update a YouTube playlist',
      annotations: { readOnlyHint: false, destructiveHint: true },
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['playlist'],
        anyOf: [
          { required: ['title'] },
          { required: ['description'] },
          { required: ['privacyStatus'] },
          { required: ['originalLanguage'] },
        ],
        properties: {
          playlist: { type: 'string' },
          originalLanguage: { type: 'string' },
          targetLanguage: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' },
          privacyStatus: { enum: ['private', 'unlisted', 'public'] },
        },
      },
      outputSchema: {
        type: 'object',
        oneOf: [
          { required, properties: { status: { const: 'updated' }, error: { type: 'null' } } },
          {
            required,
            properties: {
              status: { enum: ['notExecuted', 'failed'] },
              error: {
                required: ['code', 'message'],
                properties: { code: { not: { const: 3304 } } },
              },
            },
          },
          {
            required,
            properties: {
              status: { const: 'unconfirmed' },
              error: { required: ['code', 'message'], properties: { code: { const: 3304 } } },
            },
          },
        ],
      },
    })
    expect(tool).toHaveProperty(
      'inputSchema.properties.originalLanguage.description',
      expect.stringMatching(/BCP 47.*set as the original language/),
    )
    expect(tool).toHaveProperty(
      'inputSchema.properties.targetLanguage.description',
      expect.stringMatching(/BCP 47.*for the title and description/),
    )
    expect(tool?.description).toContain('selected YouTube channel')
    expect(tool?.description).toContain('Omit targetLanguage to edit the original text')
    expect(tool?.description).toContain('A new translation requires a title')
    expect(tool?.description).toContain('originalLanguage when adding the first translation')
    expect(tool?.description).toContain('Omitted fields are preserved')
    expect(tool?.description).toContain('empty description to clear it')
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.updated), async () => {
    prepareUpdate(Response.json(updatedResource))
    const response = await client.callTool({ name, arguments: edit })
    const expected = { playlistId, status: 'updated', error: null }
    expect(response.isError).toBe(false)
    expect(response.structuredContent).toStrictEqual(expected)
    expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(expected) }])
    expect(runTool).toHaveBeenCalledOnce()
    const [toolName, signal] = runTool.mock.calls[0]!
    expect(toolName).toBe(name)
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(getActiveChannelClient).toHaveBeenCalledOnce()
    const [mode, authorizationSignal] = getActiveChannelClient.mock.calls[0]!
    expect(mode).toBe('write')
    expect(authorizationSignal).toBe(signal)
    expect(confirmStillActive).toHaveBeenCalledOnce()
    expect(send.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET', 'PUT'])
    const body = send.mock.calls[2]?.[1]?.body
    assert(typeof body === 'string')
    expect(JSON.parse(body)).toStrictEqual(updatedResource)
  })

  it(caseTitle(cases.firstTranslation), async () => {
    const input = { playlist, originalLanguage: 'EN-us', targetLanguage: 'ja', title: '講義' }
    const expectedResource = {
      id: playlistId,
      snippet: { ...snippet, defaultLanguage: 'EN-us' },
      localizations: { ja: { title: '講義' } },
    }
    prepareUpdate(Response.json(expectedResource))

    const response = await client.callTool({ name, arguments: input })

    expect(response.isError).toBe(false)
    const expected = { playlistId, status: 'updated', error: null }
    expect(response.structuredContent).toStrictEqual(expected)
    expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(expected) }])
    expect(send.mock.calls.map(([, options]) => options?.method)).toStrictEqual([
      'GET',
      'GET',
      'PUT',
    ])
    const body = send.mock.calls[2]?.[1]?.body
    assert(typeof body === 'string')
    expect(JSON.parse(body)).toStrictEqual(expectedResource)
  })

  it(caseTitle(cases.conflict), async () => {
    prepareUpdate(new Response(null, { status: 412 }))
    const response = await client.callTool({ name, arguments: edit })
    const expected = {
      playlistId,
      status: 'failed',
      error: {
        code: 3308,
        message:
          'The playlist changed before this update. Check its current settings before editing it again.',
      },
    }
    expect(response.isError).toBe(true)
    expect(response.structuredContent).toStrictEqual(expected)
    expect(response.content).toStrictEqual([{ type: 'text', text: JSON.stringify(expected) }])
    expect(send.mock.calls.map(([, options]) => options?.method)).toEqual(['GET', 'GET', 'PUT'])
  })

  it(caseTitle(cases.invalidReference), async () => {
    const response = await client.callTool({
      name,
      arguments: { playlist: 'invalid ID', title: 'Study' },
    })
    expectMcpErrorContaining(response, '[2007]')
    expect(runTool).toHaveBeenCalledOnce()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.invalidInput, {
      missingPlaylist: { title: 'Study' },
      missingEdit: { playlist },
      targetLanguageOnly: { playlist, targetLanguage: 'ja' },
      invalidOriginalLanguage: { playlist, title: 'Study', originalLanguage: 'en_US' },
      invalidTargetLanguage: { playlist, description: '', targetLanguage: ' ja ' },
      nullEdit: { playlist, title: 'Study', description: null },
      unknownField: { playlist, privacyStatus: 'unlisted', unknown: true },
    }),
  )('$name', async ({ data }) => {
    expectMcpErrorContaining(
      await client.callTool({ name, arguments: data }),
      'Input validation error:',
    )
    expect(runTool).not.toHaveBeenCalled()
    expect(getActiveChannelClient).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })
})
