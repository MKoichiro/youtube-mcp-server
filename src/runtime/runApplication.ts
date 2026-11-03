import type { youtube_v3 } from '@googleapis/youtube'

import { readHttpConfig, readStdioConfig } from '#src/config'
import { AppError, ERROR_NAMES as EN } from '#src/errors/index'
import { logger } from '#src/logging/index'
import type { Result } from '#src/result/index'
import { createYoutubeClient } from '#src/youtubeDataApi/createYoutubeClient'

import type { ProcessShutdown } from './processShutdown.ts'
import { createHttpRunner } from './runHttpServer.ts'
import { createStdioRunner } from './runStdioServer.ts'

/** 接続方式によらず，起動処理が runner へ要求する停止の理由． */
type LaunchStopReason =
  'CONFIGURATION_ERROR' | 'STARTUP_ERROR' | 'UNEXPECTED_ERROR' | 'SIGINT' | 'SIGTERM'

/** 起動処理が使う，接続方式ごとの runner の操作． */
type Runner<Config> = {
  readonly shutdown: Pick<ProcessShutdown<LaunchStopReason>, 'stop'>
  readonly start: (youtubeClient: youtube_v3.Youtube, config: Config) => void
}

/**
 * 設定とクライアントを確認し，runner を起動する．
 *
 * @remarks
 * 設定とクライアント生成の失敗は `server.startup_failed` を記録して停止を開始する．
 * 両方の成功後に，シグナルと未捕捉の失敗の処理を一度だけ登録する．
 * 起動後の未捕捉の例外と Promise の拒否は，`server.runtime_failed` を記録して停止を開始する．
 * 原因の message と stack はログへ出力しない．
 *
 * @param runner - 接続方式ごとの起動・停止の操作．
 * @param config - 接続方式の設定の検証結果．
 * @param createClient - 検証・trim 済み API キーから共有クライアントを生成する関数．
 */
const launch = <Config extends { readonly youtubeApiKey: string }>(
  runner: Runner<Config>,
  config: Result<Config>,
  createClient: typeof createYoutubeClient,
): void => {
  if (!config.ok) {
    logger.error('server.startup_failed', { error: config.error })
    void runner.shutdown.stop('CONFIGURATION_ERROR')
    return
  }

  let youtubeClient: youtube_v3.Youtube
  try {
    youtubeClient = createClient(config.data.youtubeApiKey)
  } catch (cause) {
    logger.error('server.startup_failed', { error: new AppError(EN.UNEXPECTED_ERROR, { cause }) })
    void runner.shutdown.stop('STARTUP_ERROR')
    return
  }

  // 設定とクライアント生成の成功後，一つの runner に対して一度だけ登録する．
  process.on('SIGINT', () => void runner.shutdown.stop('SIGINT'))
  process.on('SIGTERM', () => void runner.shutdown.stop('SIGTERM'))

  // 既定の処理では，伏字化されていない原因の全文が stderr へ出力される．
  const stopAfterUnexpectedFailure = (cause: unknown): void => {
    logger.error('server.runtime_failed', { error: new AppError(EN.UNEXPECTED_ERROR, { cause }) })
    void runner.shutdown.stop('UNEXPECTED_ERROR')
  }
  process.on('uncaughtException', stopAfterUnexpectedFailure)
  process.on('unhandledRejection', stopAfterUnexpectedFailure)

  runner.start(youtubeClient, config.data)
}

/**
 * 選択した接続方式の runner と設定を用意し，起動する．
 *
 * @remarks
 * プロセスの入口から一度だけ呼ぶ．
 *
 * @param transport - 起動する接続方式．
 * @param createClient - 検証・trim 済み API キーから共有クライアントを生成する関数．
 * 省略時は `createYoutubeClient` を使う．
 * @returns 起動または停止処理の開始後に戻る．HTTP の待受開始と停止の完了は待たない．
 */
export const runApplication = (
  transport: 'stdio' | 'http',
  createClient: typeof createYoutubeClient = createYoutubeClient,
): void => {
  if (transport === 'http') {
    launch(createHttpRunner(), readHttpConfig(), createClient)
  } else {
    launch(createStdioRunner(), readStdioConfig(), createClient)
  }
}
