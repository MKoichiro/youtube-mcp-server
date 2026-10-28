import { readConfig } from './config.ts'
import { AppError, ERROR_NAMES as EN } from './errors/index.ts'
import { abortLogging, logger, shutdownLogging } from './logging/index.ts'
import { createMcpServer } from './server/createMcpServer.ts'
import { createMcpServerLifecycle } from './server/lifecycle.ts'
import { type HttpServerHandle, startHttpServer } from './transport/http.ts'
import { createYoutubeClient } from './youtube/createYoutubeClient.ts'

const EXIT_CODES = {
  configuration_error: 1,
  startup_error: 1,
  http_server_error: 1,
  sigint: 130,
  sigterm: 143,
} as const

type FailureName =
  typeof EN.UNEXPECTED_ERROR | typeof EN.MCP_RUNTIME_ERROR | typeof EN.HTTP_SERVER_ERROR

/**
 * 共通の Tool を公開する HTTP サーバーを起動する．
 *
 * @remarks
 * プロセスの入口から一度だけ呼ぶ．
 * 起動・接続・Tool の終了を待ってからログを終了する．
 * 最初の停止要求から 1 秒を共通期限とする．
 *
 * @param createClient - 検証済みの API キーから YouTube クライアントを生成する関数．
 * @returns 起動処理を予約して戻る．待受開始や終了の完了は待たない．
 */
export const runHttpServer = (
  createClient: typeof createYoutubeClient = createYoutubeClient,
): void => {
  let handle: HttpServerHandle | undefined
  let pendingStartup: Promise<void> = Promise.resolve()
  let stopping = false

  const startupController = new AbortController()
  const startupAbortReason = new Error('HTTP startup was stopped.')
  const handledErrors = new WeakSet<Error>()

  const recordFailure = (event: string, name: FailureName, cause: unknown): void => {
    if (cause instanceof Error) {
      if (handledErrors.has(cause)) {
        return
      }
      handledErrors.add(cause)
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

  const stop = (reason: keyof typeof EXIT_CODES): void => {
    if (stopping) {
      return
    }
    stopping = true

    const exitCode = Number(process.exitCode) || EXIT_CODES[reason]
    process.exitCode = exitCode
    setTimeout(() => {
      try {
        handle?.forceClose()
      } finally {
        abortLogging()
        process.exit(exitCode)
      }
    }, 1_000).unref()
    logger.info('server.stopping', { reason, exitCode })

    // 新規 MCP 生成と起動待ちを止め，接続の終了も並行して進める．
    const pendingLifecycle = lifecycle.close()
    startupController.abort(startupAbortReason)
    const pendingTransport = Promise.resolve()
      .then(() => handle?.close())
      .catch(reportHttpError)

    void (async () => {
      try {
        const results = await Promise.allSettled([
          pendingLifecycle,
          pendingTransport,
          pendingStartup,
        ])
        for (const result of results) {
          if (result.status === 'rejected') {
            reportError(result.reason)
          }
        }
      } finally {
        await shutdownLogging()
      }
    })()
  }

  const config = readConfig('http')
  if (config.ok === false) {
    logger.error('server.startup_failed', { error: config.error })
    stop('configuration_error')
    return
  }

  // readConfig の戻り値は両 transport の union なので，HTTP 側へ絞り込む．
  if (config.data.transport !== 'http') {
    recordFailure(
      'server.startup_failed',
      EN.UNEXPECTED_ERROR,
      new Error('Expected HTTP configuration.'),
    )
    stop('startup_error')
    return
  }
  const { youtubeApiKey, http } = config.data

  let youtubeClient: ReturnType<typeof createYoutubeClient>
  try {
    youtubeClient = createClient(youtubeApiKey)
  } catch (cause) {
    recordFailure('server.startup_failed', EN.UNEXPECTED_ERROR, cause)
    stop('startup_error')
    return
  }

  process.on('SIGINT', () => stop('sigint'))
  process.on('SIGTERM', () => stop('sigterm'))

  logger.info('server.starting')

  // 参照を代入してから起動するため，同期的な停止通知でも起動 Promise を待てる．
  pendingStartup = Promise.resolve()
    .then(async () => {
      if (stopping) {
        return
      }

      const started = await startHttpServer(
        () => createMcpServer(youtubeClient, lifecycle, reportError),
        http,
        {
          shutdownSignal: startupController.signal,
          reportError,
          onServerError: (cause) => {
            reportHttpError(cause)
            stop('http_server_error')
          },
        },
      )

      handle = started
      if (stopping) {
        // 停止要求の後に待受が成功した場合も，返された資源を必ず閉じる．
        await started.close()
        return
      }

      logger.info('server.started', {
        params: { host: '127.0.0.1', port: started.port, path: '/mcp' },
      })
    })
    .catch((cause: unknown) => {
      const abortedByStop =
        stopping &&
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
      stop('http_server_error')
    })
}
