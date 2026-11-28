import type { McpServerFactory } from '@modelcontextprotocol/server'
import {
  serveStdio,
  type StdioServerHandle,
  StdioServerTransport,
} from '@modelcontextprotocol/server/stdio'

import type { ReportError } from '#src/server/lifecycle'

/**
 * Starts a stdio connection and reports its closure to the process runner.
 *
 * @param factory - Factory for the MCP instance serving the connection.
 * @param onConnectionClose - Callback invoked after the SDK reports the connection closed.
 * @param reportError - Reports connection failures.
 * @returns A handle for requesting closure of the stdio connection.
 */
export const startStdioServer = (
  factory: McpServerFactory,
  onConnectionClose: () => void,
  reportError: ReportError,
): StdioServerHandle => {
  const transport = new StdioServerTransport()
  const handle = serveStdio(factory, { transport, onerror: reportError })
  const onclose = transport.onclose

  transport.onclose = () => {
    try {
      onclose?.call(transport)
    } finally {
      onConnectionClose()
    }
  }

  return handle
}
