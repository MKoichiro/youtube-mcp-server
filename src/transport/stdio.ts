import type { McpServerFactory } from '@modelcontextprotocol/server'
import {
  serveStdio,
  type StdioServerHandle,
  StdioServerTransport,
} from '@modelcontextprotocol/server/stdio'

import type { ReportError } from '#src/server/lifecycle'

/** stdio 接続を開始し，接続終了をプロセスの起動処理へ通知する． */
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
