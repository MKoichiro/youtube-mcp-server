import { getCallSites } from 'node:util'

import type { Level } from 'pino'

import { createLoggerManager } from './loggerManager.ts'
import type { Logger, LoggingConfig, LogMethod } from './types.ts'

export { summarizeCause } from './summarizeCause.ts'
export type { Logger, LogRecord, LoggingOptions, LoggingConfig } from './types.ts'

/**
 * Creates a logging facility from the configured levels and record formatter.
 *
 * @remarks
 * Each entry in config.levels becomes a method on logger.
 * TypeScript derives the method names from the same list.
 *
 * config.formatRecord converts application input into output fields.
 * The logger adds an event name, the call site, and a stack trace.
 * The first log call initializes the destination. Logging failures are contained.
 *
 * shutdownLogging stops accepting records and waits for the destination.
 * An output failure or abortLogging can end the wait before all records are written.
 * abortLogging stops accepting records and attempts to discard buffered output.
 * Both operations permanently disable the logger.
 *
 * @param config - Level names, an options reader, and a formatter for one log record.
 * @returns The logger and its shutdown and abort functions.
 */
export const createLogging = <L extends Level, Fields>(config: LoggingConfig<L, Fields>) => {
  const { getPinoLogger, abortLogging, shutdownLogging } = createLoggerManager(config.readOptions)

  /**
   * Builds the logger method for one configured level.
   *
   * @param level - Pino severity at which the method writes.
   * @returns A method that formats enabled events and writes them to the shared destination.
   */
  const createLogMethod = (level: L): LogMethod<Fields> =>
    /**
     * Formats and writes one event if the destination accepts this severity.
     *
     * @param event - Event name used in the structured output.
     * @param fields - Optional application fields passed to the formatter.
     * @returns No value.
     */
    function log(event: string, fields?: Fields): void {
      const pinoLogger = getPinoLogger()

      if (pinoLogger === undefined) {
        return
      }

      try {
        // Skip stack capture and formatting for disabled levels.
        if (!pinoLogger.isLevelEnabled(level)) {
          return
        }

        // Expose this function directly as logger.info and the other level methods.
        // With no intervening wrapper, stack frame
        // [1] identifies the application call site.
        const caller = getCallSites(2, { sourceMap: true })[1]

        const trace = {
          name: 'Log',
          message: event,
          stack: undefined as string | undefined,
        }

        // Exclude this function so the stack starts at the call site.
        Error.captureStackTrace(trace, log)

        const record = config.formatRecord(event, fields)

        pinoLogger[level](
          {
            ...record.fields,

            // Assign reserved fields after the application fields so they take precedence.
            event,
            source:
              caller === undefined
                ? undefined
                : {
                    file: caller.scriptName,
                    line: caller.lineNumber,
                    column: caller.columnNumber,
                    function: caller.functionName,
                  },
            stack: trace.stack,
          },
          record.message,
        )
      } catch {
        // Keep formatting and write failures local to this log record.
        // Logging this failure here would repeat the operation that just failed.
      }
    }

  // Object.fromEntries loses the relationship between individual keys and methods.
  // Restore it here, where every configured level has a corresponding method.
  const logger = Object.fromEntries(
    config.levels.map((level) => [level, createLogMethod(level)] as const),
  ) as Logger<L, Fields>

  return { logger, abortLogging, shutdownLogging }
}
