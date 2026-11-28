import type { youtube_v3 } from '@googleapis/youtube'

import { readHttpConfig, readStdioConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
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
   * @param youtubeClient - Shared client for YouTube API requests.
   * @param config - Validated configuration for this transport.
   * @returns No value.
   */
  readonly start: (youtubeClient: youtube_v3.Youtube, config: Config) => void
}

/**
 * Validates configuration and client creation before starting the runner.
 *
 * @remarks
 * Configuration or client creation failure logs server.startup_failed and starts shutdown.
 * After both succeed, signal and uncaught failure handlers are registered once.
 * Uncaught exceptions and promise rejections at runtime log server.runtime_failed and start shutdown.
 * Diagnostics omit the underlying cause's message and stack.
 *
 * @param runner - Startup and shutdown operations for this transport.
 * @param config - Result of validating transport configuration.
 * @param createClient - Factory for a shared client using the validated and trimmed API key.
 * @returns No value. Startup or shutdown has been initiated when this returns.
 */
const launch = <Config extends { readonly youtubeApiKey: string }>(
  runner: Runner<Config>,
  config: Result<Config>,
  createClient: typeof createYoutubeClient,
): void => {
  if (!config.ok) {
    logger.error('server.startup_failed', { error: config.error })
    void runner.shutdown.stop('CONFIGURATION_ERROR')
    return
  }

  let youtubeClient: youtube_v3.Youtube
  try {
    youtubeClient = createClient(config.data.youtubeApiKey)
  } catch (cause) {
    logger.error('server.startup_failed', { error: new AppError(EN.UNEXPECTED_ERROR, { cause }) })
    void runner.shutdown.stop('STARTUP_ERROR')
    return
  }

  // Register once for this runner after configuration and client creation succeed.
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

  runner.start(youtubeClient, config.data)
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
 * @returns No value. Startup or shutdown continues asynchronously.
 */
export const runApplication = (
  transport: 'stdio' | 'http',
  createClient: typeof createYoutubeClient = createYoutubeClient,
): void => {
  if (transport === 'http') {
    launch(createHttpRunner(), readHttpConfig(), createClient)
  } else {
    launch(createStdioRunner(), readStdioConfig(), createClient)
  }
}
