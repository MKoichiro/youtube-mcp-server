import { readConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import { createYoutubeClient } from '#src/youtube/createYoutubeClient'

import { createHttpRunner } from './runHttpServer.ts'
import { createStdioRunner } from './runStdioServer.ts'

/** 設定と共有クライアントを準備し，一つの接続方式を起動する． */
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
