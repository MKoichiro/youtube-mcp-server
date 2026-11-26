import { McpServer } from '@modelcontextprotocol/server'

import { SERVER_INFO } from '#src/serverInfo'
import type { ToolDependencies } from '#src/tools/createToolDependencies'
import { registerTools } from '#src/tools/registerTools'

import type { McpServerLifecycle, ReportError } from './lifecycle.ts'

/**
 * 共通の Tool を持つ MCP インスタンスを生成し，終了待機の対象へ登録する．
 *
 * @param dependencies - 同じプロセスの MCP インスタンス間で共有する Tool の依存先．
 * @param lifecycle - 生成したインスタンスと Tool の終了を追跡する管理オブジェクト．
 * @param reportError - MCP の実行時障害を記録する関数．
 * @returns Tool を登録し，lifecycle で追跡を開始した MCP インスタンス．
 * @throws lifecycle が停止中の場合．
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
