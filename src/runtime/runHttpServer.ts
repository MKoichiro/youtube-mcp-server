import type { youtube_v3 } from '@googleapis/youtube'

import type { HttpAppConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { createMcpServer } from '#src/server/createMcpServer'
import { createMcpServerLifecycle } from '#src/server/lifecycle'
import { createToolDependencies } from '#src/tools/createToolDependencies'
import { type HttpServerHandle, startHttpServer } from '#src/transport/http'

import { createDuplicateErrorCheck } from './createDuplicateErrorCheck.ts'
import { createProcessShutdown } from './processShutdown.ts'

type FailureName =
  typeof EN.UNEXPECTED_ERROR | typeof EN.MCP_RUNTIME_ERROR | typeof EN.HTTP_SERVER_ERROR

/**
 * HTTP の待受・接続・Tool の終了を管理する runner を生成する．
 *
 * @remarks
 * `start` はクライアントと HTTP 設定を受け取り，待受開始を予約して戻る．
 * 起動中の停止は待受開始を中止し，停止後に得た handle も閉じる．
 * 待受の障害ではプロセスの停止を開始するが，個別要求の障害では停止しない．
 *
 * @returns 起動する `start` と，停止要求・完了待機を行う `shutdown`．
 */
export const createHttpRunner = () => {
  let handle: HttpServerHandle | undefined
  let pendingStartup: Promise<void> = Promise.resolve()

  const startupController = new AbortController()
  const startupAbortReason = new Error('HTTP startup was stopped.')
  const isDuplicateError = createDuplicateErrorCheck()

  const recordFailure = (event: string, name: FailureName, cause: unknown): void => {
    if (isDuplicateError(cause)) {
      return
    }
    logger.error(event, { error: new AppError(name, { cause }) })
  }

  // 一要求の障害は記録するが，プロセス全体の停止理由にはしない．
  const reportError = (cause: unknown): void => {
    recordFailure('mcp.runtime_failed', EN.MCP_RUNTIME_ERROR, cause)
  }

  const reportHttpError = (cause: unknown): void => {
    recordFailure('server.runtime_failed', EN.HTTP_SERVER_ERROR, cause)
  }

  const lifecycle = createMcpServerLifecycle(reportError)
  const shutdown = createProcessShutdown<
    | 'CONFIGURATION_ERROR'
    | 'STARTUP_ERROR'
    | 'HTTP_SERVER_ERROR'
    | 'UNEXPECTED_ERROR'
    | 'SIGINT'
    | 'SIGTERM'
  >({
    reportError,
    beginCleanup: () => {
      // 新規 MCP 生成と起動待ちを止め，接続の終了も並行して進める．
      const pendingLifecycle = lifecycle.close()
      startupController.abort(startupAbortReason)
      const pendingTransport = Promise.resolve()
        .then(() => handle?.close())
        .catch(reportHttpError)
      return [pendingLifecycle, pendingTransport, pendingStartup]
    },
    onDeadline: () => {
      handle?.forceClose()
    },
  })

  /**
   * HTTP の待受開始を予約し，各要求で使う Tool の依存先を起動時に一度用意する．
   *
   * @param youtubeClient - 動画情報・字幕 Tool 用の API キークライアント．
   * @param config - 検証済みの HTTP 起動設定．
   * @returns 待受開始を予約して戻り，値は返さない．
   */
  const start = (youtubeClient: youtube_v3.Youtube, config: HttpAppConfig): void => {
    logger.info('server.starting')

    // 参照を代入してから起動するため，同期的な停止通知でも起動 Promise を待てる．
    pendingStartup = Promise.resolve()
      .then(async () => {
        if (shutdown.stopping) {
          return
        }

        // HTTP 要求ごとに作る MCP インスタンスで，字幕の保持領域と認可取得関数を共有する．
        const dependencies = createToolDependencies(youtubeClient, (cleanup) =>
          lifecycle.trackCleanup(cleanup),
        )
        const started = await startHttpServer(
          () => createMcpServer(dependencies, lifecycle, reportError),
          config.http,
          {
            shutdownSignal: startupController.signal,
            reportError,
            onServerError: (cause) => {
              reportHttpError(cause)
              void shutdown.stop('HTTP_SERVER_ERROR')
            },
          },
        )

        handle = started
        if (shutdown.stopping) {
          // 停止要求の後に待受が成功した場合も，返された資源を必ず閉じる．
          await started.close()
          return
        }

        logger.info('server.started', {
          params: { host: started.host, port: started.port, path: started.path },
        })
      })
      .catch((cause: unknown) => {
        const abortedByStop =
          shutdown.stopping &&
          startupController.signal.aborted &&
          (cause === startupAbortReason ||
            (cause instanceof Error &&
              cause.name === 'AbortError' &&
              cause.cause === startupAbortReason))

        if (abortedByStop) {
          return
        }

        // 開始失敗と，停止後に得た handle の close 失敗を区別する．
        recordFailure(
          handle === undefined ? 'server.startup_failed' : 'server.runtime_failed',
          EN.HTTP_SERVER_ERROR,
          cause,
        )
        // pendingStartup を待つ終了処理を，pendingStartup 自身から待たない．
        void shutdown.stop('HTTP_SERVER_ERROR')
      })
  }

  return { shutdown, start }
}
