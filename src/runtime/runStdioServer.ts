import type { youtube_v3 } from '@googleapis/youtube'

import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle } from '#src/server/lifecycle'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { startStdioServer } from '#src/transport/stdio'

import { createDuplicateErrorCheck } from './createDuplicateErrorCheck.ts'
import { createProcessShutdown } from './processShutdown.ts'

/**
 * stdio の接続と Tool の終了を管理する runner を生成する．
 *
 * @remarks
 * `start` は共有クライアントを受け取って stdio 接続を開始する．
 * 接続終了時は `CONNECTION_CLOSED` を理由にプロセスの停止を開始する．
 *
 * @returns 起動する `start` と，停止要求・完了待機を行う `shutdown`．
 */
export const createStdioRunner = () => {
  let handle: ReturnType<typeof startStdioServer> | null = null
  const isDuplicateError = createDuplicateErrorCheck()

  /** 同一の Error の重複を除き，実行時の障害を記録する． */
  const reportError = (cause: unknown): void => {
    // transport と server の両方へ通知された同一例外をまとめる．
    if (isDuplicateError(cause)) {
      return
    }
    logger.error('mcp.runtime_failed', { error: new AppError(EN.MCP_RUNTIME_ERROR, { cause }) })
  }

  const lifecycle = createMcpServerLifecycle(reportError)
  const shutdown = createProcessShutdown<
    | 'CONFIGURATION_ERROR'
    | 'STARTUP_ERROR'
    | 'CONNECTION_CLOSED'
    | 'UNEXPECTED_ERROR'
    | 'SIGINT'
    | 'SIGTERM'
  >({
    reportError,
    beginCleanup: () => {
      // 新規生成を止め，MCP 側と stdio 側の終了を並行して始める．
      const pendingLifecycle = lifecycle.close()
      const pendingTransport = Promise.resolve().then(() => handle?.close())
      return [pendingLifecycle, pendingTransport]
    },
  })

  /**
   * Tool の依存先を一度用意して stdio 接続を開始する．
   *
   * @param youtubeClient - 動画情報・字幕 Tool 用の API キークライアント．
   * @returns 接続開始を要求した後に戻り，値は返さない．
   */
  const start = (youtubeClient: youtube_v3.Youtube): void => {
    logger.info('server.starting')
    const dependencies = createToolDependencies(youtubeClient, (cleanup) =>
      lifecycle.trackCleanup(cleanup),
    )
    handle = startStdioServer(
      () => createMcpServer(dependencies, lifecycle, reportError),
      () => void shutdown.stop('CONNECTION_CLOSED'),
      reportError,
    )
  }

  return { shutdown, start }
}
