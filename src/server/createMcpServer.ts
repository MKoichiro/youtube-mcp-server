import type { youtube_v3 } from '@googleapis/youtube'
import { McpServer } from '@modelcontextprotocol/server'

import { SERVER_INFO } from '#src/serverInfo'
import { registerGetVideoInfo } from '#src/tools/getVideoInfo/registerGetVideoInfo'

import type { McpServerLifecycle, ReportError } from './lifecycle.ts'

/**
 * 共通の Tool を持つ MCP インスタンスを生成し，終了待機の対象へ登録する．
 *
 * @param youtubeClient - 登録した Tool が要求ごとに共有する YouTube クライアント．
 * @param lifecycle - 生成したインスタンスと Tool の終了を追跡する管理オブジェクト．
 * @param reportError - MCP の実行時障害を記録する関数．
 * @returns Tool を登録し，lifecycle で追跡を開始した MCP インスタンス．
 * @throws lifecycle が停止中の場合．
 */
export const createMcpServer = (
  youtubeClient: youtube_v3.Youtube,
  lifecycle: McpServerLifecycle,
  reportError: ReportError,
): McpServer => {
  if (lifecycle.stopping) {
    throw new Error('Cannot create an MCP server during shutdown.')
  }

  const server = new McpServer({ name: SERVER_INFO.NAME, version: SERVER_INFO.VERSION })
  server.server.onerror = reportError
  const waitForGetVideoInfo = registerGetVideoInfo(server, youtubeClient)
  lifecycle.track(server, waitForGetVideoInfo)

  return server
}
