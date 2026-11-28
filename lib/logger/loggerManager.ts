import pino, { type Level, type Logger } from 'pino'

import { redactLogLine } from './redactLogLine.ts'
import type { LoggingOptions } from './types.ts'

/**
 * Manages Pino and its destination for one logging facility.
 *
 * @remarks
 * Construction leaves both the logger and the destination uninitialized.
 * The first getPinoLogger call reads the options and starts asynchronous output to stderr.
 *
 * Each manager maintains independent state.
 * Stopping one manager leaves other loggers running.
 *
 * @param readOptions - Reads validated logging options once at initialization.
 * @returns Functions for accessing Pino, aborting output, and shutting down.
 */
export const createLoggerManager = <L extends Level>(readOptions: () => LoggingOptions<L>) => {
  let pinoLogger: Logger | undefined
  let destination: ReturnType<typeof pino.destination> | undefined
  let destroyDestination: (() => void) | undefined
  let accepting = true
  let retries = 0
  let closePromise: Promise<void> | undefined
  let resolveClose: (() => void) | undefined

  /**
   * Release the destination reference and resolve any shutdown waiters.
   *
   * @remarks
   * Disable further logging and initialization.
   * Destination destruction is handled separately.
   *
   * @returns No value.
   */
  const complete = (): void => {
    accepting = false
    pinoLogger = undefined
    destination = undefined
    destroyDestination = undefined
    resolveClose?.()
    resolveClose = undefined
  }

  /**
   * Stops accepting records and attempts to discard buffered output.
   *
   * @remarks
   * Used after an output failure or when the shutdown deadline expires.
   * Repeated calls are safe, including before initialization.
   *
   * @returns No value.
   */
  const abortLogging = (): void => {
    const destroy = destroyDestination

    complete()

    try {
      destroy?.()
    } catch {
      // Avoid logging destination failures to the same destination.
    }
  }

  /**
   * Reads the options and initializes the stderr destination and Pino.
   *
   * @returns No value.
   */
  const initialize = (): void => {
    try {
      // The application determines how to obtain configuration from the environment.
      // This module consumes the supplied options.
      const options = readOptions()

      // Exclude empty strings because replaceAll would insert replacements between characters.
      const redactValues = options.redactValues.filter((value) => value.length > 0)

      destination = pino.destination({
        dest: process.stderr.fd,
        sync: false,
        minLength: 0,
        maxLength: options.maxBufferBytes,

        // Retry only while the destination is live and the retry budget remains.
        retryEAGAIN: () => destroyDestination !== undefined && retries++ < options.maxRetries,
      })

      // Save the original destroy method before Pino installs its EPIPE handler.
      destroyDestination = destination.destroy.bind(destination)

      destination.on('error', abortLogging)
      destination.on('close', complete)
      destination.on('finish', complete)
      destination.on('drain', () => {
        retries = 0
      })

      const created = pino(
        {
          level: options.level,
          base: options.base,
          hooks: {
            streamWrite: (line) => redactLogLine(line, redactValues),
          },
        },
        destination,
      )

      // An output error during initialization must leave the logger disabled.
      if (accepting) {
        pinoLogger = created
      }
    } catch {
      abortLogging()
    }
  }

  /**
   * Provides the Pino instance while the logger accepts records.
   *
   * @remarks
   * Initialization failure, output failure, or shutdown yields undefined.
   * Stopping the manager permanently disables initialization.
   *
   * @returns The active logger, or undefined when logging is disabled.
   */
  const getPinoLogger = (): Logger | undefined => {
    if (!accepting) {
      return undefined
    }

    if (pinoLogger === undefined) {
      initialize()
    }

    return pinoLogger
  }

  /**
   * Stops accepting records and waits for the destination to finish.
   *
   * @remarks
   * Repeated calls return the same promise.
   * Calling this before initialization resolves without creating a destination.
   *
   * An output failure or abortLogging also resolves the promise,
   * so some buffered records may be lost.
   *
   * The stderr file descriptor stays open.
   * The application manages the shutdown deadline and process exit.
   *
   * @returns A shared promise settled when the destination finishes, fails, or is aborted.
   */
  const shutdownLogging = (): Promise<void> => {
    if (closePromise !== undefined) {
      return closePromise
    }

    accepting = false

    closePromise = new Promise<void>((resolve) => {
      if (destination === undefined) {
        resolve()
        return
      }

      resolveClose = resolve

      try {
        // Wait for end to complete so buffered writes can finish.
        destination.end()
      } catch {
        abortLogging()
      }
    })

    return closePromise
  }

  return { getPinoLogger, abortLogging, shutdownLogging }
}
