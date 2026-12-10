import { afterEach, assert, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'

import type { StdioAppConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { runApplication } from '#src/runtime/runApplication'
import { createHttpRunner } from '#src/runtime/runHttpServer'
import { createStdioRunner } from '#src/runtime/runStdioServer'
import type { ServiceDependencies } from '#src/tools/createToolDependencies'
import type { VideoAnalyzer } from '#src/videoAnalysis'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'
import { caseRows, caseTitle } from '#test/cases/helpers'
import { runApplicationSuite } from '#test/cases/unit/runtime/runApplication'
import { YTF } from '#test/fixtures/youtube'

// Replace the runners so that startup opens neither stdio nor an HTTP listener.
vi.mock('#src/runtime/runHttpServer')
vi.mock('#src/runtime/runStdioServer')
vi.mock('#src/logging/index', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#src/logging/index')>()),
  logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const cases = runApplicationSuite.cases
const transports = { stdio: 'stdio', http: 'http' } as const
const geminiApiKey = 'gemini-test-key'
const geminiModel = 'gemini-test-model'
const youtubeClient = createYoutubeClient(YTF.API_KEY.DUMMY)
const analyzer: VideoAnalyzer = { analyze: vi.fn() }

// The stdio runner's start ignores the configuration, so one mock serves both transports.
const runner = {
  shutdown: { stopping: false, stop: vi.fn(() => Promise.resolve()) },
  start: vi.fn<(services: ServiceDependencies, config?: StdioAppConfig) => void>(),
}
const createClient = vi.fn<typeof createYoutubeClient>(() => youtubeClient)
const createVideoAnalyzer = vi.fn<(apiKey: string) => VideoAnalyzer>(() => analyzer)
let processOn: MockInstance

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(createStdioRunner).mockReturnValue(runner)
  vi.mocked(createHttpRunner).mockReturnValue(runner)
  // Record handler registration without adding listeners to the test process.
  processOn = vi.spyOn(process, 'on').mockImplementation(() => process)
  vi.stubEnv('YOUTUBE_API_KEY', YTF.API_KEY.DUMMY)
  vi.stubEnv('YOUTUBE_MCP_GEMINI_API_KEY', undefined)
  vi.stubEnv('YOUTUBE_MCP_GEMINI_MODEL', undefined)
  vi.stubEnv('HTTP_PORT', undefined)
  vi.stubEnv('HTTP_ALLOWED_HOSTS', undefined)
  vi.stubEnv('HTTP_ALLOWED_ORIGINS', undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('runApplication', () => {
  it.each(caseRows(cases.withoutGeminiKey, transports))('$name', ({ data: transport }) => {
    runApplication(transport, createClient, createVideoAnalyzer)

    expect(createClient).toHaveBeenCalledExactlyOnceWith(YTF.API_KEY.DUMMY)
    expect(createVideoAnalyzer).not.toHaveBeenCalled()
    expect(runner.start).toHaveBeenCalledExactlyOnceWith(
      { youtubeClient, videoAnalysis: null },
      expect.objectContaining({ youtubeApiKey: YTF.API_KEY.DUMMY, gemini: null }),
    )
    expect(runner.start.mock.calls[0]?.[0].youtubeClient).toBe(youtubeClient)
    expect(processOn.mock.calls.map(([event]) => event as unknown)).toEqual([
      'SIGINT',
      'SIGTERM',
      'uncaughtException',
      'unhandledRejection',
    ])
    expect(runner.shutdown.stop).not.toHaveBeenCalled()
  })

  it.each(caseRows(cases.withGeminiKey, transports))('$name', ({ data: transport }) => {
    vi.stubEnv('YOUTUBE_MCP_GEMINI_API_KEY', `  ${geminiApiKey}  `)
    vi.stubEnv('YOUTUBE_MCP_GEMINI_MODEL', `  ${geminiModel}  `)

    runApplication(transport, createClient, createVideoAnalyzer)

    expect(createVideoAnalyzer).toHaveBeenCalledExactlyOnceWith(geminiApiKey)
    expect(runner.start).toHaveBeenCalledExactlyOnceWith(
      { youtubeClient, videoAnalysis: { analyzer, model: geminiModel } },
      expect.objectContaining({ gemini: { apiKey: geminiApiKey, model: geminiModel } }),
    )
    const services = runner.start.mock.calls[0]?.[0]
    expect(services?.youtubeClient).toBe(youtubeClient)
    expect(services?.videoAnalysis?.analyzer).toBe(analyzer)
    expect(runner.shutdown.stop).not.toHaveBeenCalled()
  })

  it(caseTitle(cases.analyzerCreationFailure), () => {
    vi.stubEnv('YOUTUBE_MCP_GEMINI_API_KEY', geminiApiKey)
    const cause = new Error('private-analyzer-failure')
    createVideoAnalyzer.mockImplementationOnce(() => {
      throw cause
    })

    runApplication('stdio', createClient, createVideoAnalyzer)

    expect(logger.error).toHaveBeenCalledOnce()
    const [event, fields] = vi.mocked(logger.error).mock.calls[0] ?? []
    expect(event).toBe('server.startup_failed')
    const error = fields?.error
    assert(error instanceof AppError)
    expect(error.name).toBe(EN.UNEXPECTED_ERROR)
    expect(error.cause).toBe(cause)
    expect(runner.shutdown.stop).toHaveBeenCalledExactlyOnceWith('STARTUP_ERROR')
    expect(runner.start).not.toHaveBeenCalled()
    expect(processOn).not.toHaveBeenCalled()
  })
})
