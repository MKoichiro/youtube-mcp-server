import type { Level } from 'pino'
import { z } from 'zod'

import type { LoggingOptions } from '#lib/logger/index'
import { SERVER_INFO } from '#src/serverInfo'

/**
 * Authoritative list of log levels accepted and exposed by this application.
 *
 * @remarks
 * Logger methods, LogLevel, and environment validation all derive from this list.
 * The satisfies check ensures Pino supports every name.
 */
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const satisfies readonly Level[]

/**
 * Log levels used by this application.
 *
 * @useDeclaredType
 */
export type LogLevel = (typeof LOG_LEVELS)[number]

/** Default for an unset or invalid LOG_LEVEL. */
export const LOG_LEVEL_FALLBACK = 'info' satisfies LogLevel

/**
 * The application validates external input before passing a level to the logging facility.
 * The schema's fallback handles undefined, empty strings, and unsupported names.
 *
 * @example
 * ```json
 * "warn"
 * ```
 */
const logLevelSchema = z.enum(LOG_LEVELS).catch(LOG_LEVEL_FALLBACK)

/**
 * Builds logging options from the environment and application defaults.
 *
 * @remarks
 * createLogging invokes this function on the first log call.
 * Importing the module leaves the environment unread.
 *
 * LOG_LEVEL is trimmed and remains case-sensitive.
 * For example, INFO is unsupported and falls back to info.
 *
 * Logging can start without an API key.
 * Startup errors still need to be recorded when configuration is incomplete,
 * so server startup validates the required key.
 *
 * The YouTube and Gemini API keys are redacted when set.
 * They are trimmed like the startup configuration, so the redacted values match the keys in use.
 *
 * @param env - Environment to read. Defaults to process.env at call time.
 * @returns Options used to initialize the logging facility.
 */
export const readLoggingOptions = (
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): LoggingOptions<LogLevel> => {
  const apiKey = env.YOUTUBE_API_KEY?.trim()
  const geminiApiKey = env.YOUTUBE_MCP_GEMINI_API_KEY?.trim()

  return {
    level: logLevelSchema.parse(env.LOG_LEVEL?.trim()),

    // Choose shared application metadata here.
    base: {
      name: SERVER_INFO.NAME,
      serverVersion: SERVER_INFO.VERSION,
      pid: process.pid,
    },

    // Pass secret values to the logger without exposing environment variable names.
    // The logging facility ignores empty strings, so only unset keys are removed here.
    redactValues: [apiKey, geminiApiKey].filter((value) => value !== undefined),

    // Bound the output buffer and retries.
    maxBufferBytes: 256 * 1024,
    maxRetries: 3,
  }
}
