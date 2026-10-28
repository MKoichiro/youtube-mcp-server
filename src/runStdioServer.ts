import { readConfig } from './config.ts'
import { AppError, ERROR_NAMES as EN } from './errors/index.ts'
import { abortLogging, logger, shutdownLogging } from './logging/index.ts'
import { createMcpServer } from './server/createMcpServer.ts'
import { createMcpServerLifecycle } from './server/lifecycle.ts'
import { startStdioServer } from './transport/stdio.ts'
import { createYoutubeClient } from './youtube/createYoutubeClient.ts'

// プロセスの終了方針は，ロガーの設定ではなくアプリの起動・終了処理に属する．
// このモジュールだけで使用するため，公開用の設定モジュールへ切り出さない．
const EXIT_CODES = {
  configuration_error: 1,
  connection_closed: 0,
  sigint: 130,
  sigterm: 143,
} as const

/**
 * API キーを確認し，共通の Tool を公開する stdio サーバーを起動する．
 *
 * @remarks
 * 接続と Tool の終了を待ってからログを終了する．
 * 最初の終了要求から 1 秒を共通期限とし，既存の非ゼロ終了コードを保持する．
 *
 * @param createClient - 検証・trim 済みの API キーから YouTube クライアントを生成する関数．
 * @returns 接続または設定エラーによる終了処理の開始後に戻る．終了の完了は待たない．
 */
export const runStdioServer = (
  createClient: typeof createYoutubeClient = createYoutubeClient,
): void => {
  let handle: ReturnType<typeof startStdioServer> | null = null
  let stopping = false
  const handledErrors = new WeakSet<Error>()

  /** 同一の Error の重複を除き，実行時の障害を記録する． */
  const reportError = (cause: unknown): void => {
    // transport と server の両方へ通知された同一例外をまとめる．
    if (cause instanceof Error) {
      if (handledErrors.has(cause)) {
        return
      }
      handledErrors.add(cause)
    }
    logger.error('mcp.runtime_failed', { error: new AppError(EN.MCP_RUNTIME_ERROR, { cause }) })
  }

  const lifecycle = createMcpServerLifecycle(reportError)

  /** 最初の終了理由を保持し，接続・Tool・ログの終了を一つの期限内で進める． */
  const stop = (reason: keyof typeof EXIT_CODES): void => {
    if (stopping) {
      return
    }
    stopping = true

    const exitCode = Number(process.exitCode) || EXIT_CODES[reason]
    process.exitCode = exitCode
    setTimeout(() => {
      abortLogging()
      process.exit(exitCode)
    }, 1_000).unref()
    logger.info('server.stopping', { reason, exitCode })

    // 新規生成を止め，MCP 側と stdio 側の終了を並行して始める．
    const pendingLifecycle = lifecycle.close()
    const pendingTransport = Promise.resolve().then(() => handle?.close())

    void (async () => {
      try {
        const results = await Promise.allSettled([pendingLifecycle, pendingTransport])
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

  // API キーの取得と検証
  const config = readConfig('stdio')
  if (config.ok === false) {
    logger.error('server.startup_failed', { error: config.error })
    stop('configuration_error')
    return
  }
  const youtubeClient = createClient(config.data.youtubeApiKey)

  // シグナルハンドラの登録
  process.on('SIGINT', () => stop('sigint'))
  process.on('SIGTERM', () => stop('sigterm'))

  // サーバーの起動処理
  logger.info('server.starting')
  handle = startStdioServer(
    () => createMcpServer(youtubeClient, lifecycle, reportError),
    () => stop('connection_closed'),
    reportError,
  )
}
