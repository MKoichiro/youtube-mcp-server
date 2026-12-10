import type { youtube_v3 } from '@googleapis/youtube'

import { type GeminiConfig, readHttpConfig, readStdioConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { createGeminiClient } from '#src/gemini/createGeminiClient'
import { createGeminiVideoAnalyzer } from '#src/gemini/createGeminiVideoAnalyzer'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import type { VideoAnalysisDependency } from '#src/tools/analyzeVideo/handleAnalyzeVideo'
import type { ServiceDependencies } from '#src/tools/createToolDependencies'
import type { VideoAnalyzer } from '#src/videoAnalysis'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'

import type { ProcessShutdown } from './processShutdown.ts'
import { createHttpRunner } from './runHttpServer.ts'
import { createStdioRunner } from './runStdioServer.ts'

/** Transport-independent reasons startup can give a runner for stopping. */
type LaunchStopReason =
  'CONFIGURATION_ERROR' | 'STARTUP_ERROR' | 'UNEXPECTED_ERROR' | 'SIGINT' | 'SIGTERM'

/** Transport-specific runner operations used during startup. */
type Runner<Config> = {
  readonly shutdown: Pick<ProcessShutdown<LaunchStopReason>, 'stop'>
  /**
   * Starts the configured transport.
   *
   * @param services - YouTube client and optional video analysis shared by every MCP instance.
   * @param config - Validated configuration for this transport.
   * @returns No value.
   */
  readonly start: (services: ServiceDependencies, config: Config) => void
}

/**
 * Creates the video analyzer shared by every MCP instance.
 *
 * @param apiKey - Nonempty, trimmed key read from YOUTUBE_MCP_GEMINI_API_KEY.
 * @returns The analyzer that handleAnalyzeVideo calls once per analyze-video request.
 */
export type CreateVideoAnalyzer = (apiKey: string) => VideoAnalyzer

/**
 * Creates the Gemini video analyzer used unless startup receives another factory.
 *
 * @param apiKey - Nonempty, trimmed key read from YOUTUBE_MCP_GEMINI_API_KEY.
 * @returns The analyzer that sends requests to the Gemini Developer API. Creating it sends no
 * request.
 */
const createDefaultVideoAnalyzer: CreateVideoAnalyzer = (apiKey) =>
  createGeminiVideoAnalyzer(createGeminiClient(apiKey))

/**
 * Validates configuration and creates the shared dependencies before starting the runner.
 *
 * @remarks
 * Configuration failure, or failure to create the YouTube client or the video analyzer, logs
 * server.startup_failed and starts shutdown. The analyzer is created only when a Gemini API key is
 * configured.
 * After these succeed, signal and uncaught failure handlers are registered once.
 * Uncaught exceptions and promise rejections at runtime log server.runtime_failed and start shutdown.
 * Diagnostics omit the underlying cause's message and stack.
 *
 * @param runner - Startup and shutdown operations for this transport.
 * @param config - Result of validating transport configuration.
 * @param createClient - Factory for a shared client using the validated and trimmed API key.
 * @param createVideoAnalyzer - Factory for the shared analyzer using the trimmed Gemini API key.
 * @returns No value. Startup or shutdown has been initiated when this returns.
 */
const launch = <
  Config extends { readonly youtubeApiKey: string; readonly gemini: GeminiConfig | null },
>(
  runner: Runner<Config>,
  config: Result<Config>,
  createClient: typeof createYoutubeClient,
  createVideoAnalyzer: CreateVideoAnalyzer,
): void => {
  if (!config.ok) {
    logger.error('server.startup_failed', { error: config.error })
    void runner.shutdown.stop('CONFIGURATION_ERROR')
    return
  }

  let youtubeClient: youtube_v3.Youtube
  let videoAnalysis: VideoAnalysisDependency | null
  try {
    youtubeClient = createClient(config.data.youtubeApiKey)
    const { gemini } = config.data
    // Without a Gemini API key, analyze-video reports that analysis is not configured.
    videoAnalysis =
      gemini === null ? null : { analyzer: createVideoAnalyzer(gemini.apiKey), model: gemini.model }
  } catch (cause) {
    logger.error('server.startup_failed', { error: new AppError(EN.UNEXPECTED_ERROR, { cause }) })
    void runner.shutdown.stop('STARTUP_ERROR')
    return
  }

  // Register once for this runner after configuration and dependency creation succeed.
  process.on('SIGINT', () => void runner.shutdown.stop('SIGINT'))
  process.on('SIGTERM', () => void runner.shutdown.stop('SIGTERM'))

  /**
   * Reports an uncaught failure and starts shutdown.
   * The default process handler would print the original cause to stderr.
   *
   * @param cause - Uncaught exception or rejection reason.
   * @returns No value.
   */
  const stopAfterUnexpectedFailure = (cause: unknown): void => {
    logger.error('server.runtime_failed', { error: new AppError(EN.UNEXPECTED_ERROR, { cause }) })
    void runner.shutdown.stop('UNEXPECTED_ERROR')
  }
  process.on('uncaughtException', stopAfterUnexpectedFailure)
  process.on('unhandledRejection', stopAfterUnexpectedFailure)

  runner.start({ youtubeClient, videoAnalysis }, config.data)
}

/**
 * Prepares configuration and starts the runner for the selected transport.
 *
 * @remarks
 * The process entry point calls this once.
 *
 * @param transport - Transport to start.
 * @param createClient - Factory for a shared client using the validated and trimmed API key.
 * Defaults to createYoutubeClient.
 * @param createVideoAnalyzer - Factory for the shared video analyzer. Startup calls it once, only
 * when a Gemini API key is configured. Defaults to the Gemini analyzer. Tests pass one that sends
 * requests to a loopback server.
 * @returns No value. Startup or shutdown continues asynchronously.
 */
export const runApplication = (
  transport: 'stdio' | 'http',
  createClient: typeof createYoutubeClient = createYoutubeClient,
  createVideoAnalyzer: CreateVideoAnalyzer = createDefaultVideoAnalyzer,
): void => {
  if (transport === 'http') {
    launch(createHttpRunner(), readHttpConfig(), createClient, createVideoAnalyzer)
  } else {
    launch(createStdioRunner(), readStdioConfig(), createClient, createVideoAnalyzer)
  }
}
