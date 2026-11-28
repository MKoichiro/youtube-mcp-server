import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

import { createLogging } from '#lib/logger/index'

import { LOG_LEVELS, readLoggingOptions } from './config.ts'
import { formatRecord, type LogContext, type LogFields } from './formatRecord.ts'

export type { LogFields } from './formatRecord.ts'

// Tool names and invocation IDs belong to the MCP application's diagnostics.
// The logging library can operate independently of this context.
const logContext = new AsyncLocalStorage<LogContext>()

/**
 * Runs a callback with logging context for one tool invocation.
 *
 * @remarks
 * Asynchronous work started by the callback inherits its context.
 * The callback's result is returned directly, preserving promise identity.
 * Exceptions propagate to the caller. Logging is explicit.
 *
 * @param toolName - Name of the tool being invoked.
 * @param callback - Operation to execute within the context.
 * @returns The value returned by the callback.
 * @throws Propagates synchronous exceptions from the callback.
 */
export const withLogContext = <T>(toolName: string, callback: () => T): T =>
  logContext.run({ logContextId: randomUUID(), toolName }, callback)

/**
 * Shared logging facility for this application.
 *
 * @remarks
 * Construct the methods and manager here.
 * Defer reading the environment and creating the destination until the first log call.
 *
 * Expose the returned methods directly so the stack records the application
 * call site of logger.info and the other logging methods.
 */
export const { logger, abortLogging, shutdownLogging } = createLogging({
  levels: LOG_LEVELS,
  readOptions: readLoggingOptions,
  formatRecord: (event, fields: LogFields = {}) =>
    formatRecord(event, fields, logContext.getStore()),
})
