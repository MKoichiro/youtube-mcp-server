import type { CallToolResult } from '@modelcontextprotocol/server'

import { ERROR_NAMES as EN } from '#src/errors/index'
import { logger, withLogContext } from '#src/logging/index'
import { failure, type Result } from '#src/result/index'

/**
 * Tool-specific operation. A failure can carry a body of the same type as a success.
 *
 * @typeParam Data - Data returned when the handler produces a result body.
 * @param requestSignal - Cancellation signal supplied by the runner.
 * @returns A promise resolving to a success with data or a failure with an optional body.
 * @throws Rejects on cancellation or an unexpected exception.
 */
export type ToolHandler<Data = unknown> = (
  requestSignal: AbortSignal,
) => Promise<Result<Data, Data>>

/**
 * Runs a tool with cancellation checks, request-scoped logging, and MCP response conversion.
 *
 * @remarks
 * A request aborted before execution starts produces no logs. During execution, cancellation takes
 * precedence over the handler's outcome.
 * A result body is returned as structured content and JSON text. A failure without a body returns
 * its public message and code. Handler and serialization exceptions become unexpected errors.
 * Start and completion logs omit tool input, output, and the cancellation reason.
 *
 * @typeParam Data - Result body type inferred from the handler for this call.
 * @param toolName - Name used in the log context.
 * @param requestSignal - Request cancellation signal supplied by the SDK.
 * @param handler - Tool-specific operation.
 * @returns A promise resolving to an MCP success or error response.
 * @throws Rejects with the request signal's reason on cancellation.
 */
export type RunTool = <Data>(
  toolName: string,
  requestSignal: AbortSignal,
  handler: ToolHandler<Data>,
) => Promise<CallToolResult>

/** Execution and shutdown operations created by {@link createToolRunner}. */
export interface ToolRunner {
  /** Executes a tool and tracks it until settlement. See {@link RunTool} for the call contract. */
  readonly runTool: RunTool
  /**
   * Waits for all tool executions pending when called.
   *
   * @returns A promise resolving after all tracked calls settle, including failed calls.
   */
  readonly waitForTools: () => Promise<void>
}

/**
 * Converts the handler's result to its public MCP response.
 *
 * @param result - The handler's outcome, including any result body.
 * @returns Structured content and JSON text for a body, or a public error message and code.
 * @throws If the body cannot be represented as JSON text.
 */
const toToolResponse = (result: Result<unknown, unknown>): CallToolResult => {
  const { data } = result
  if (!result.ok && data === undefined) {
    const { message, code } = result.error
    return { isError: true, content: [{ type: 'text', text: `${message} [${code}]` }] }
  }

  const text = JSON.stringify(data)
  if (text === undefined) {
    throw new TypeError('Tool result body cannot be represented as JSON text.')
  }
  return {
    isError: !result.ok,
    structuredContent: data,
    content: [{ type: 'text', text }],
  }
}

/**
 * Runs a handler in its log context and converts its result to an MCP response.
 *
 * @typeParam Data - Result body type supplied by the handler.
 * @param toolName - Tool name used in log events.
 * @param requestSignal - Signal checked after the handler settles.
 * @param handler - Tool-specific operation.
 * @returns A promise resolving to the public MCP response.
 * @throws Rejects with the abort reason when cancelled.
 */
const executeTool = <Data>(
  toolName: string,
  requestSignal: AbortSignal,
  handler: ToolHandler<Data>,
): Promise<CallToolResult> =>
  withLogContext(toolName, async (): Promise<CallToolResult> => {
    const startedAt = performance.now()
    logger.debug('tool.started')

    let result: Result<Data, Data>
    let toolResult: CallToolResult
    try {
      result = await handler(requestSignal)
      requestSignal.throwIfAborted() // Discard the result if the request was cancelled while waiting.
      toolResult = toToolResponse(result)
      requestSignal.throwIfAborted() // A custom toJSON method can cancel during serialization.
    } catch (cause) {
      if (requestSignal.aborted) {
        logger.info('tool.completed', {
          outcome: 'cancelled',
          durationMs: performance.now() - startedAt,
        })

        requestSignal.throwIfAborted()
      }

      result = failure(EN.UNEXPECTED_ERROR, { cause })
      toolResult = toToolResponse(result)
    }

    const durationMs = performance.now() - startedAt
    if (result.ok) {
      logger.info('tool.completed', { outcome: 'success', durationMs })
    } else {
      const { error } = result
      logger[error.level]('tool.completed', { outcome: 'failure', durationMs, error })
    }
    return toolResult
  })

/**
 * Creates an execution tracker shared by all tools on one MCP server.
 *
 * @remarks
 * The wait function covers this runner's calls pending when the wait began. Calls
 * started later are tracked separately.
 *
 * @returns The shared runTool and waitForTools functions.
 */
export const createToolRunner = (): ToolRunner => {
  const pendingCalls = new Set<Promise<CallToolResult>>()

  /**
   * Executes and tracks one call until its response settles.
   *
   * @param toolName - Tool name used in the log context.
   * @param requestSignal - Cancellation signal supplied by the SDK.
   * @param handler - Tool-specific operation.
   * @returns A promise resolving to the public MCP response.
   * @throws Rejects with the request signal's reason on cancellation.
   */
  const runTool: RunTool = async (toolName, requestSignal, handler) => {
    // Check for cancellation before starting any work.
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
     * @returns A promise resolving after all tracked calls settle, including failed calls.
     */
    waitForTools: async (): Promise<void> => {
      await Promise.allSettled(pendingCalls)
    },
  }
}
