import type { McpServerFactory } from '@modelcontextprotocol/server'
import {
  serveStdio,
  type StdioServerHandle,
  StdioServerTransport,
} from '@modelcontextprotocol/server/stdio'

import type { ReportError } from '#src/server/lifecycle'

/**
 * stdio 接続を開始し，接続終了をプロセスの起動処理へ通知する．
 *
 * @param factory - 接続に対応する MCP インスタンスを生成する関数．
 * @param onConnectionClose - SDK の close 通知の後に呼ぶ接続終了の通知先．
 * @param reportError - 接続処理の障害を記録する関数．
 * @returns stdio 接続の終了を要求できる handle．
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
