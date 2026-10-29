import { readConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { createYoutubeClient } from '#src/youtube/createYoutubeClient'

import { createHttpRunner } from './runHttpServer.ts'
import { createStdioRunner } from './runStdioServer.ts'

/**
 * 設定と共有クライアントを準備し，選択した接続方式を起動する．
 *
 * @remarks
 * プロセスの入口から一度だけ呼ぶ．設定・クライアントの生成後にシグナルを登録する．
 * 設定失敗はログ記録後に停止を開始する．HTTP のクライアント生成失敗も同様に扱う．
 * stdio のクライアント生成で生じた同期例外は捕捉しない．
 *
 * @param transport - 起動する接続方式．
 * @param createClient - 検証・trim 済み API キーから共有クライアントを生成する関数．
 * 省略時は `createYoutubeClient` を使う．
 * @returns 起動または停止処理の開始後に戻る．HTTP の待受開始と停止の完了は待たない．
 * @throws stdio のクライアント生成が同期的に失敗した場合．
 */
export const runApplication = (
  transport: 'stdio' | 'http',
  createClient: typeof createYoutubeClient = createYoutubeClient,
): void => {
  const httpRunner = transport === 'http' ? createHttpRunner() : undefined
  const runner = httpRunner ?? createStdioRunner()
  const config = readConfig(transport)
  if (config.ok === false) {
    logger.error('server.startup_failed', { error: config.error })
    void runner.shutdown.stop('configuration_error')
    return
  }

  // readConfig は両 transport の union を返すため，HTTP 側へ絞り込む．
  if (httpRunner !== undefined && config.data.transport !== 'http') {
    logger.error('server.startup_failed', {
      error: new AppError(EN.UNEXPECTED_ERROR, {
        cause: new Error('Expected HTTP configuration.'),
      }),
    })
    void httpRunner.shutdown.stop('startup_error')
    return
  }

  let youtubeClient: ReturnType<typeof createYoutubeClient>
  if (httpRunner !== undefined) {
    try {
      youtubeClient = createClient(config.data.youtubeApiKey)
    } catch (cause) {
      logger.error('server.startup_failed', { error: new AppError(EN.UNEXPECTED_ERROR, { cause }) })
      void httpRunner.shutdown.stop('startup_error')
      return
    }
  } else {
    youtubeClient = createClient(config.data.youtubeApiKey)
  }

  // 設定とクライアント生成の成功後，一つの runner に対して一度だけ登録する．
  process.on('SIGINT', () => void runner.shutdown.stop('sigint'))
  process.on('SIGTERM', () => void runner.shutdown.stop('sigterm'))
  runner.start(youtubeClient, config.data)
}
