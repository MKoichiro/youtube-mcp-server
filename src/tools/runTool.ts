import type { CallToolResult } from '@modelcontextprotocol/server'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger, withLogContext } from '#src/logging/index'
import type { Result } from '#src/result/index'

/**
 * Tool-specific operation. Successful data is used for structured content and JSON text.
 *
 * @param requestSignal - Cancellation signal supplied by the runner.
 * @returns A promise resolving to successful data or an expected application failure.
 * @throws Rejects on cancellation or an unexpected exception.
 */
export type ToolHandler = (requestSignal: AbortSignal) => Promise<Result<unknown>>

/**
 * Runs a tool with cancellation checks, request-scoped logging, and MCP response conversion.
 *
 * @remarks
 * A request aborted before execution starts produces no logs. During execution, cancellation takes
 * precedence over the handler's outcome.
 * A successful response contains structured content and JSON text. Expected failures expose only
 * their code and message. Other exceptions, including JSON serialization failures, become unexpected
 * application errors.
 * Start and completion logs omit tool input, output, and the cancellation reason.
 *
 * @param toolName - Name used in the log context.
 * @param requestSignal - Request cancellation signal supplied by the SDK.
 * @param handler - Tool-specific operation.
 * @returns A promise resolving to an MCP success or error response.
 * @throws Rejects with the request signal's reason on cancellation.
 */
export type RunTool = (
  toolName: string,
  requestSignal: AbortSignal,
  handler: ToolHandler,
) => Promise<CallToolResult>

/** Execution and shutdown operations created by {@link createToolRunner}. */
export interface ToolRunner {
  /** Executes a tool and tracks it until settlement. See {@link RunTool} for the call contract. */
  readonly runTool: RunTool
  /**
   * Waits for all tool executions pending when called.
   *
   * @returns A promise resolving after those executions settle, including failed calls.
   */
  readonly waitForTools: () => Promise<void>
}

/**
 * Runs a handler in its log context and converts its result to an MCP response.
 *
 * @param toolName - Tool name used in log events.
 * @param requestSignal - Signal checked after the handler settles.
 * @param handler - Tool-specific operation.
 * @returns A promise resolving to the public MCP response.
 * @throws Rejects with the abort reason when cancelled.
 */
const executeTool = (
  toolName: string,
  requestSignal: AbortSignal,
  handler: ToolHandler,
): Promise<CallToolResult> =>
  withLogContext(toolName, async (): Promise<CallToolResult> => {
    const startedAt = performance.now()
    logger.debug('tool.started')

    /**
     * Logs the original application error and builds its public response.
     *
     * @param error - Failure to log using its configured level.
     * @returns An MCP error response containing the public message and code.
     */
    const completeFailure = (error: AppError): CallToolResult => {
      logger[error.level]('tool.completed', {
        outcome: 'failure',
        durationMs: performance.now() - startedAt,
        error,
      })

      return {
        isError: true,
        content: [{ type: 'text', text: `${error.message} [${error.code}]` }],
      }
    }

    let toolResult: CallToolResult
    try {
      const result = await handler(requestSignal)
      requestSignal.throwIfAborted() // Discard the result if the request was cancelled while waiting.

      if (!result.ok) {
        return completeFailure(result.error)
      }

      // Commit to success only after JSON serialization finishes.
      toolResult = {
        isError: false,
        structuredContent: result.data,
        content: [{ type: 'text', text: JSON.stringify(result.data) }],
      }
    } catch (cause) {
      if (requestSignal.aborted) {
        logger.info('tool.completed', {
          outcome: 'cancelled',
          durationMs: performance.now() - startedAt,
        })

        requestSignal.throwIfAborted()
      }

      return completeFailure(new AppError(EN.UNEXPECTED_ERROR, { cause }))
    }

    logger.info('tool.completed', {
      outcome: 'success',
      durationMs: performance.now() - startedAt,
    })
    return toolResult
  })

/**
 * Creates an execution tracker shared by all tools on one MCP server.
 *
 * @remarks
 * The wait function covers this runner's calls pending when it is invoked, including failures. Calls
 * started later are tracked separately.
 * @returns The shared runTool and waitForTools functions.
 */
export const createToolRunner = (): ToolRunner => {
  const pendingCalls = new Set<Promise<CallToolResult>>()

  /**
   * Executes and tracks one call until its response settles.
   *
   * @param toolName - Tool name for scoped logging.
   * @param requestSignal - Cancellation signal forwarded to the handler.
   * @param handler - Operation executed within the request context.
   * @returns A promise resolving to the resulting MCP response.
   * @throws Rejects with the request signal's abort reason on cancellation.
   */
  const runTool: RunTool = async (toolName, requestSignal, handler) => {
    // Check for cancellation before starting any new work.
    requestSignal.throwIfAborted()

    const pending = executeTool(toolName, requestSignal, handler)
    pendingCalls.add(pending)

    try {
      return await pending
    } finally {
      pendingCalls.delete(pending)
    }
  }

  return {
    runTool,
    /**
     * Waits for the pending calls captured by this invocation.
     *
     * @returns A promise resolving after all captured calls settle.
     */
    waitForTools: async (): Promise<void> => {
      await Promise.allSettled(pendingCalls)
    },
  }
}
