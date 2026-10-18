import pino, { type Level, type Logger } from 'pino'
import type { LoggingOptions } from './types.ts'

/**
 * 一つのロギング基盤に属する Pino と出力先の管理処理を生成する．
 *
 * @remarks
 * この関数を呼んだだけでは Pino や出力先を作らない．
 * 初回の getPinoLogger で設定を取得し，stderr への非同期出力を開始する．
 *
 * 状態はこの関数の呼び出しごとに独立する．
 * 一つのロガーを停止しても，別に生成したロガーは停止しない．
 *
 * @param readOptions - 初期化時に一度取得する，検証済みのログ設定．
 * @returns Pino の取得，出力の中断，正常終了のための関数．
 */
export const createLoggerManager = <L extends Level>(readOptions: () => LoggingOptions<L>) => {
  let pinoLogger: Logger | undefined
  let destination: ReturnType<typeof pino.destination> | undefined
  let destroyDestination: (() => void) | undefined
  let accepting = true
  let retries = 0
  let closePromise: Promise<void> | undefined
  let resolveClose: (() => void) | undefined

  /**
   * 出力先への参照を外し，終了待ちを解消する．
   *
   * @remarks
   * 終了後の記録と再初期化を防ぐ．
   * 出力先自体の破棄は，この関数では実行しない．
   */
  const complete = (): void => {
    accepting = false
    pinoLogger = undefined
    destination = undefined
    destroyDestination = undefined
    resolveClose?.()
    resolveClose = undefined
  }

  /**
   * 新規受付を止め，未出力ログの破棄を試みる．
   *
   * @remarks
   * 出力障害時や，アプリ側の終了期限を超えた場合に使用する．
   * 未初期化なら出力先を作らず，繰り返し呼んでも再開しない．
   */
  const abortLogging = (): void => {
    const destroy = destroyDestination

    complete()

    try {
      destroy?.()
    } catch {
      // ログ出力先の障害を，再び同じ出力先へ記録しようとしない．
    }
  }

  /** 設定を取得し，stderr の出力先と Pino を初期化する． */
  const initialize = (): void => {
    try {
      // 環境変数の名前や取得方法はアプリが決める．
      // このモジュールは，渡された設定だけを使う．
      const options = readOptions()

      // 空文字列を replaceAll の対象にすると各文字の間にも置換が入るため，除外する．
      const redactValues = options.redactValues.filter((value) => value.length > 0)

      destination = pino.destination({
        dest: process.stderr.fd,
        sync: false,
        minLength: 0,
        maxLength: options.maxBufferBytes,

        // 出力先が生存している間だけ，指定された回数まで再試行する．
        retryEAGAIN: () => destroyDestination !== undefined && retries++ < options.maxRetries,
      })

      // Pino による EPIPE 対応の差し替え前に，元の destroy を保持する．
      destroyDestination = destination.destroy.bind(destination)

      destination.on('error', abortLogging)
      destination.on('close', complete)
      destination.on('finish', complete)
      destination.on('drain', () => {
        retries = 0
      })

      const created = pino(
        {
          level: options.level,
          base: options.base,
          hooks: {
            // JSON を一度解析し，文字列「値」の中だけを置換する．
            // 元のエラーや params は書き換えず，JSON の構造も維持する．
            streamWrite: (line) =>
              redactValues.length === 0
                ? line
                : JSON.stringify(JSON.parse(line), (_key, value: unknown) =>
                    typeof value === 'string'
                      ? redactValues.reduce(
                          (text, secret) => text.replaceAll(secret, '[Redacted]'),
                          value,
                        )
                      : value,
                  ) + '\n',
          },
        },
        destination,
      )

      // 初期化中に出力障害が通知された場合は，再び有効にしない．
      if (accepting) {
        pinoLogger = created
      }
    } catch {
      abortLogging()
    }
  }

  /**
   * 記録を受け付けている間だけ Pino を返す．
   *
   * @remarks
   * 初期化失敗，出力障害，終了開始後は undefined を返す．
   * 停止後に新しい Pino を作り直すことはない．
   */
  const getPinoLogger = (): Logger | undefined => {
    if (!accepting) {
      return undefined
    }

    if (pinoLogger === undefined) {
      initialize()
    }

    return pinoLogger
  }

  /**
   * 新規受付を止め，受付済みログの出力先が終了するまで待つ．
   *
   * @remarks
   * 繰り返し呼ぶと同じ Promise を返す．
   * 未初期化なら出力先を作らずに解決する．
   *
   * 出力障害や abortLogging でも解決するため，
   * すべてのログが書き出されたことまで保証するものではない．
   *
   * stderr のファイル記述子自体は閉じない．
   * 待機期限とプロセス終了は，アプリの起動・終了処理が管理する．
   */
  const shutdownLogging = (): Promise<void> => {
    if (closePromise !== undefined) {
      return closePromise
    }

    accepting = false

    closePromise = new Promise<void>((resolve) => {
      if (destination === undefined) {
        resolve()
        return
      }

      resolveClose = resolve

      try {
        // flush の呼び出しだけで済ませず，end に対する完了通知を待つ．
        destination.end()
      } catch {
        abortLogging()
      }
    })

    return closePromise
  }

  return { getPinoLogger, abortLogging, shutdownLogging }
}
