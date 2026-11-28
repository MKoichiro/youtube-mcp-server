import { McpServer } from '@modelcontextprotocol/server'

import { SERVER_INFO } from '#src/serverInfo'
import type { ToolDependencies } from '#src/tools/createToolDependencies'
import { registerTools } from '#src/tools/registerTools'

import type { McpServerLifecycle, ReportError } from './lifecycle.ts'

/**
 * Creates an MCP instance, registers the shared tools, and tracks the instance for shutdown.
 *
 * @param dependencies - Tool dependencies shared by MCP instances in this process.
 * @param lifecycle - Lifecycle that tracks instances and waits for their tools.
 * @param reportError - Function for reporting MCP runtime failures.
 * @returns An MCP instance with registered tools and active lifecycle tracking.
 * @throws When the lifecycle is already shutting down.
 */
export const createMcpServer = (
  dependencies: ToolDependencies,
  lifecycle: McpServerLifecycle,
  reportError: ReportError,
): McpServer => {
  if (lifecycle.stopping) {
    throw new Error('Cannot create an MCP server during shutdown.')
  }

  const server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  server.server.onerror = reportError
  const waitForTools = registerTools(server, dependencies)
  lifecycle.track(server, waitForTools)

  return server
}
