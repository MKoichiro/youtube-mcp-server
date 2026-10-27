import type { youtube_v3 } from '@googleapis/youtube'
import { McpServer } from '@modelcontextprotocol/server'

import { SERVER_INFO } from '#src/serverInfo'
import { registerGetVideoInfo } from '#src/tools/registerGetVideoInfo'

import type { McpServerLifecycle, ReportError } from './lifecycle.ts'

/** 共通の Tool を持つ MCP インスタンスを生成し，終了待機の対象へ登録する． */
export const createMcpServer = (
  youtubeClient: youtube_v3.Youtube,
  lifecycle: McpServerLifecycle,
  reportError: ReportError,
): McpServer => {
  if (lifecycle.stopping) {
    throw new Error('Cannot create an MCP server during shutdown.')
  }

  const server = new McpServer(SERVER_INFO)
  server.server.onerror = reportError
  const waitForGetVideoInfo = registerGetVideoInfo(server, youtubeClient)
  lifecycle.track(server, waitForGetVideoInfo)

  return server
}
