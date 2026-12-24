import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import { createTranscriptStore } from '#src/tools/getVideoTranscript/createTranscriptStore'
import {
  type GetVideoTranscriptDependencies,
  handleGetVideoTranscript,
} from '#src/tools/getVideoTranscript/handleGetVideoTranscript'
import { registerGetVideoTranscript } from '#src/tools/getVideoTranscript/registerGetVideoTranscript'
import type { TranscriptPage } from '#src/tools/getVideoTranscript/transcriptPage'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerGetVideoTranscriptSuite } from '#test/cases/integration/tools/getVideoTranscript/registerGetVideoTranscript'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/tools/getVideoTranscript/handleGetVideoTranscript', () => ({
  handleGetVideoTranscript: vi.fn(),
}))

const cases = registerGetVideoTranscriptSuite.cases
const name = 'get-video-transcript'
const cursor = 'previous-page-cursor'
const video = `https://youtu.be/${YTF.VIDEO_ID.DEFAULT}`
const handle = vi.mocked(handleGetVideoTranscript)
const runTool = vi.fn<RunTool>()
const page: TranscriptPage = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  language: 'en',
  subtitleType: 'manual',
  segments: [{ startSeconds: 0, endSeconds: 1, text: 'First line' }],
  nextCursor: null,
}
let dependencies: GetVideoTranscriptDependencies
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  handle.mockReset().mockResolvedValue(success(page))
  dependencies = {
    youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
    store: createTranscriptStore(),
    trackCleanup: vi.fn(),
  }
  runner = createToolRunner()
  runTool.mockReset().mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'transcript-registration-test', version: '1.0.0' })
  registerGetVideoTranscript(server, dependencies, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerGetVideoTranscript', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    expect(tool).toMatchObject({
      name,
      title: 'Get YouTube video transcript',
      annotations: { readOnlyHint: true },
      inputSchema: {
        type: 'object',
        if: { required: ['cursor'] },
        then: { maxProperties: 1 },
        else: { required: ['video'] },
        additionalProperties: false,
      },
      outputSchema: {
        type: 'object',
        anyOf: [
          { required: ['videoId', 'language', 'subtitleType', 'segments', 'nextCursor'] },
          { required: ['videoId', 'error', 'subtitles'] },
        ],
      },
    })
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual([
      'cursor',
      'languages',
      'subtitleType',
      'video',
    ])
    expect(tool?.description).toContain('languages')
    expect(tool?.description).toContain('subtitleType')
    expect(tool?.description).toContain('timestamped subtitles')
    expect(tool?.description).toContain('previous nextCursor')
    expect(tool?.description).toContain('null nextCursor')
    expect(runTool).not.toHaveBeenCalled()
    expect(handle).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.dispatch, {
      first: { video },
      preferred: { video, languages: ['en', 'ja'], subtitleType: 'automatic' },
      next: { cursor },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expect(runTool).toHaveBeenCalledExactlyOnceWith(
      name,
      expect.any(AbortSignal),
      expect.any(Function),
    )
    const signal = runTool.mock.calls[0]?.[1]
    expect(handle).toHaveBeenCalledExactlyOnceWith(input, dependencies, signal)
    expect(handle.mock.calls[0]?.[1]).toBe(dependencies)
    expect(handle.mock.calls[0]?.[2]).toBe(signal)
    expect(response).toMatchObject({
      isError: false,
      structuredContent: page,
      content: [{ type: 'text', text: JSON.stringify(page) }],
    })
  })

  it.each(
    caseRows(cases.invalidInput, {
      neither: {},
      mixed: { cursor, languages: ['en'] },
      invalidTag: { video, languages: ['en', 'und'] },
      both: { video, cursor },
      extra: { video, other: 'value' },
      wrongType: { cursor: 1 },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(handle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.publicFailure), async () => {
    const error = new AppError(EN.INPUT_INVALID_TRANSCRIPT_CURSOR)
    handle.mockResolvedValue({ ok: false, error })
    const response = await client.callTool({ name, arguments: { cursor: '' } })
    expect(handle).toHaveBeenCalledTimes(1)
    expectMcpErrorContaining(response, `${error.message} [${error.code}]`)
  })

  it(caseTitle(cases.invalidOutput), async () => {
    handle.mockResolvedValue(
      success({ ...page, segments: [{ startSeconds: -1, endSeconds: 2, text: 'Invalid time' }] }),
    )
    const response = await client.callTool({ name, arguments: { video } })
    expectMcpErrorContaining(response, 'Output validation error:')
  })

  it(caseTitle(cases.cancellation), async () => {
    let finish!: () => void
    const pendingHandler = new Promise<void>((resolve) => {
      finish = resolve
    })
    const started = new Promise<AbortSignal>((resolve) => {
      handle.mockImplementation(async (_input, _dependencies, signal) => {
        resolve(signal)
        await pendingHandler
        return success(page)
      })
    })
    const controller = new AbortController()
    const pending = client.callTool({ name, arguments: { video } }, { signal: controller.signal })
    const rejected = expect(pending).rejects.toBeDefined()
    try {
      const signal = await started
      expect(signal.aborted).toBe(false)
      controller.abort()
      await rejected
      await vi.waitFor(() => expect(signal.aborted).toBe(true))
    } finally {
      finish()
    }
  })
})
