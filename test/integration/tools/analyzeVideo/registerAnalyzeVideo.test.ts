import { Client, InMemoryTransport } from '@modelcontextprotocol/client'
import { McpServer } from '@modelcontextprotocol/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { success } from '#src/result/index'
import { SERVER_INFO } from '#src/serverInfo'
import {
  type AnalyzeVideoDependencies,
  handleAnalyzeVideo,
} from '#src/tools/analyzeVideo/handleAnalyzeVideo'
import { registerAnalyzeVideo } from '#src/tools/analyzeVideo/registerAnalyzeVideo'
import type { AnalyzeVideoResult } from '#src/tools/analyzeVideo/schema/structuredContentSchema'
import { createToolRunner, type RunTool, type ToolRunner } from '#src/tools/runTool'
import type { VideoAnalyzer } from '#src/videoAnalysis'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { registerAnalyzeVideoSuite } from '#test/cases/integration/tools/analyzeVideo/registerAnalyzeVideo'
import { YTF } from '#test/fixtures/youtube'
import { expectMcpErrorContaining } from '#test/helpers/mcpAssertions'

vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))
vi.mock('#src/tools/analyzeVideo/handleAnalyzeVideo', () => ({
  handleAnalyzeVideo: vi.fn(),
}))

const cases = registerAnalyzeVideoSuite.cases
const name = 'analyze-video'
const video = `https://youtu.be/${YTF.VIDEO_ID.DEFAULT}`
const question = 'When does the diagram appear?'
const model = 'gemini-test-model'
const handle = vi.mocked(handleAnalyzeVideo)
const runTool = vi.fn<RunTool>()
const analyze = vi.fn<VideoAnalyzer['analyze']>()
const result: AnalyzeVideoResult = {
  videoId: YTF.VIDEO_ID.DEFAULT,
  answer: 'The diagram appears at about 12:40.',
  evidence: [{ startSeconds: 760, endSeconds: 795, description: 'A slide shows a diagram.' }],
  analyzedRange: { startSeconds: 600, endSeconds: 1_500 },
  videoDurationSeconds: 3_600,
  settings: { fps: 2, mediaResolution: 'high', model },
}
let dependencies: AnalyzeVideoDependencies
let runner: ToolRunner
let server: McpServer
let client: Client

beforeEach(async () => {
  handle.mockReset().mockResolvedValue(success(result))
  analyze.mockReset()
  dependencies = {
    youtubeClient: createYoutubeClient(YTF.API_KEY.DUMMY),
    videoAnalysis: { analyzer: { analyze }, model },
  }
  runner = createToolRunner()
  runTool.mockReset().mockImplementation(runner.runTool)
  server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  client = new Client({ name: 'analysis-registration-test', version: '1.0.0' })
  registerAnalyzeVideo(server, dependencies, runTool)
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair()
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)])
})

afterEach(async () => {
  await Promise.all([client.close(), server.close()])
  await runner.waitForTools()
})

describe('registerAnalyzeVideo', () => {
  it(caseTitle(cases.definition), async () => {
    const { tools } = await client.listTools()
    expect(tools).toHaveLength(1)
    const [tool] = tools
    expect(tool).toMatchObject({
      name,
      title: 'Analyze YouTube video with Gemini',
      inputSchema: {
        type: 'object',
        required: ['video', 'question'],
        additionalProperties: false,
      },
      outputSchema: {
        type: 'object',
        required: [
          'videoId',
          'answer',
          'evidence',
          'analyzedRange',
          'videoDurationSeconds',
          'settings',
        ],
      },
    })
    expect(tool?.annotations).toEqual({ readOnlyHint: true })
    expect(Object.keys(tool?.inputSchema.properties ?? {}).sort()).toEqual([
      'endSeconds',
      'fps',
      'mediaResolution',
      'question',
      'startSeconds',
      'video',
    ])
    expect(tool?.description).toContain('get-video-transcript')
    expect(tool?.description).toContain("billed to the user's Gemini account")
    expect(tool?.description).toContain('low and medium mediaResolution')
    expect(tool?.description).toContain('startSeconds set to that value')
    expect(tool?.description).toContain('in evidence')
    expect(runTool).not.toHaveBeenCalled()
    expect(handle).not.toHaveBeenCalled()
    expect(analyze).not.toHaveBeenCalled()
  })

  it.each(
    caseRows(cases.dispatch, {
      required: { video, question },
      all: {
        video,
        question,
        startSeconds: 600,
        endSeconds: 1_500,
        fps: 2,
        mediaResolution: 'high',
      },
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
      structuredContent: result,
      content: [{ type: 'text', text: JSON.stringify(result) }],
    })
  })

  it.each(
    caseRows(cases.invalidInput, {
      missingQuestion: { video },
      blankQuestion: { video, question: ' \n\t ' },
      extra: { video, question, other: 'value' },
      wrongType: { video, question, startSeconds: '600' },
    }),
  )('$name', async ({ data: input }) => {
    const response = await client.callTool({ name, arguments: input })
    expectMcpErrorContaining(response, 'Input validation error:')
    expect(runTool).not.toHaveBeenCalled()
    expect(handle).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.publicFailure), async () => {
    const error = new AppError(EN.GEMINI_NOT_CONFIGURED)
    handle.mockResolvedValue({ ok: false, error })
    const response = await client.callTool({ name, arguments: { video, question } })
    expect(handle).toHaveBeenCalledTimes(1)
    expectMcpErrorContaining(response, `${error.message} [${error.code}]`)
  })

  it(caseTitle(cases.invalidOutput), async () => {
    handle.mockResolvedValue(
      success({
        ...result,
        evidence: [{ startSeconds: -1, endSeconds: 2, description: 'Invalid time' }],
      }),
    )
    const response = await client.callTool({ name, arguments: { video, question } })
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
        return success(result)
      })
    })
    const controller = new AbortController()
    const pending = client.callTool(
      { name, arguments: { video, question } },
      { signal: controller.signal },
    )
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
