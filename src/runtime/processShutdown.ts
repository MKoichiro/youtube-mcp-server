import { abortLogging, logger, shutdownLogging } from '#src/logging/index'

const SHUTDOWN_DEADLINE_MS = 1_000

/** アプリが扱う終了理由と，既存の終了コードがない場合の既定値． */
export const EXIT_CODES = {
  invalid_arguments: 1,
  configuration_error: 1,
  startup_error: 1,
  http_server_error: 1,
  unexpected_error: 1,
  connection_closed: 0,
  sigint: 130,
  sigterm: 143,
} as const

/** 終了コード表に定義された，プロセス停止の理由． */
export type ShutdownReason = keyof typeof EXIT_CODES

/** プロセスの停止状態と停止要求． */
export interface ProcessShutdown<Reason extends ShutdownReason> {
  /** 最初の停止要求を受け付けた時点から true になる． */
  readonly stopping: boolean
  /**
   * 後始末を同期的に開始し，その完了とログ終了を待つ．
   * 重複要求は最初の理由を保持し，同じ Promise を返す．
   */
  readonly stop: (reason: Reason) => Promise<void>
}

/** 接続方式ごとの後始末と，プロセス終了時の通知先． */
export interface ProcessShutdownOptions<Reason extends ShutdownReason> {
  /** 後始末を同期的に開始し，完了待ちの Promise を返す． */
  readonly beginCleanup: () => readonly Promise<void>[]
  /** 後始末の拒否を記録する．例外を送出しない． */
  readonly reportError: (cause: unknown) => void
  /** 省略時は `server.stopping` を記録する．指定時は代わりに呼び，例外を送出しない． */
  readonly onStopping?: (reason: Reason, exitCode: number) => void
  /** 期限切れ時にログの中断とプロセス終了より先に実行する． */
  readonly onDeadline?: () => void
}

/**
 * 停止要求を一度だけ受け付け，後始末とログ終了を共通の期限内で進める．
 *
 * @remarks
 * 最初の要求の理由と，既存の非ゼロ終了コードを保持する．
 * beginCleanup は同期的に呼び，返された Promise の完了と失敗の記録後にログを終了する．
 * 期限タイマーは unref し，期限までプロセスが残ればログを中断して終了する．
 * 接続方式固有の起動中止や強制切断は callback が担当する．
 *
 * @param options - 後始末，通知先と期限切れ時の処理．
 * @returns 停止中かを参照する getter と，終了完了まで待てる stop 関数．
 */
export const createProcessShutdown = <Reason extends ShutdownReason = ShutdownReason>(
  options: ProcessShutdownOptions<Reason>,
): ProcessShutdown<Reason> => {
  let completion: Promise<void> | undefined

  const stop = (reason: Reason): Promise<void> => {
    if (completion !== undefined) {
      return completion
    }

    // 後始末中の同期的な再入も同じ Promise を受け取るよう，先に登録する．
    let resolveCompletion!: () => void
    let rejectCompletion!: (cause: unknown) => void
    const pending = new Promise<void>((resolve, reject) => {
      resolveCompletion = resolve
      rejectCompletion = reject
    })
    completion = pending

    const exitCode = Number(process.exitCode) || EXIT_CODES[reason]
    process.exitCode = exitCode
    setTimeout(() => {
      try {
        options.onDeadline?.()
      } finally {
        abortLogging()
        process.exit(exitCode)
      }
    }, SHUTDOWN_DEADLINE_MS).unref()
    if (options.onStopping === undefined) {
      logger.info('server.stopping', { reason, exitCode })
    } else {
      options.onStopping(reason, exitCode)
    }

    // 後始末の開始を遅らせず，新規 MCP 生成を同期的に停止する．
    const pendingCleanup = options.beginCleanup()

    void (async () => {
      try {
        const results = await Promise.allSettled(pendingCleanup)
        for (const result of results) {
          if (result.status === 'rejected') {
            options.reportError(result.reason)
          }
        }
      } finally {
        await shutdownLogging()
      }
    })().then(resolveCompletion, rejectCompletion)

    return pending
  }

  return {
    get stopping() {
      return completion !== undefined
    },
    stop,
  }
}
