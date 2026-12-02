import type { ServerContext } from '@modelcontextprotocol/server'

/**
 * Gets the signal that stops a tool when its MCP request is cancelled or its HTTP connection closes.
 *
 * @param context - SDK context for the current tool call.
 * @returns The MCP signal for stdio, or a signal that observes both sources for an HTTP request.
 */
export const getToolRequestSignal = (context: ServerContext): AbortSignal => {
  const mcpSignal = context.mcpReq.signal
  const httpSignal = context.http?.req?.signal
  return httpSignal === undefined ? mcpSignal : AbortSignal.any([mcpSignal, httpSignal])
}
