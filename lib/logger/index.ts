import { getCallSites } from 'node:util'

import type { Level } from 'pino'

import { createLoggerManager } from './loggerManager.ts'
import type { Logger, LoggingConfig, LogMethod } from './types.ts'

export { summarizeCause } from './summarizeCause.ts'
export type { Logger, LogRecord, LoggingOptions, LoggingConfig } from './types.ts'

/**
 * レベル一覧とアプリの変換処理から，ロギング基盤を生成する．
 *
 * @remarks
 * 返す logger のメソッド名は config.levels だけから生成する．
 * 型も同じ一覧に対応するため，レベル名を別途手動で列挙しない．
 *
 * config.formatRecord が，アプリ固有の入力を出力用の項目へ変換する．
 * 基盤側は，ログイベント名・呼び出し位置・呼び出し時のスタックを追加する．
 * 出力先は初回のログ呼び出し時に初期化し，設定・出力・整形の失敗はアプリへ伝えない．
 *
 * shutdownLogging は新規受付を止め，出力先の終了を待つ．
 * 出力障害や abortLogging によっても待機が終了するため，全件の出力は保証しない．
 * abortLogging は新規受付を止め，未出力ログの破棄を試みる．
 * どちらも停止後の記録や再初期化を行わない．
 *
 * @param config - レベル一覧，設定取得関数，ログ一件分の変換関数．
 * @returns ロガーと，そのロガーに対応する終了・中断関数．
 */
export const createLogging = <L extends Level, Fields>(config: LoggingConfig<L, Fields>) => {
  const { getPinoLogger, abortLogging, shutdownLogging } = createLoggerManager(config.readOptions)

  const createLogMethod = (level: L): LogMethod<Fields> =>
    function log(event: string, fields?: Fields): void {
      const pinoLogger = getPinoLogger()

      if (pinoLogger === undefined) {
        return
      }

      try {
        // 出力対象外なら，スタック取得やアプリの変換処理も省く．
        if (!pinoLogger.isLevelEnabled(level)) {
          return
        }

        // この log を logger.info などのメソッドとして直接公開する．
        // 呼び出しごとに別のラッパーを挟まないため，
        // [1] は logger.info などを呼んだアプリ側の位置になる．
        const caller = getCallSites(2, { sourceMap: true })[1]

        const trace = {
          name: 'Log',
          message: event,
          stack: undefined as string | undefined,
        }

        // スタックからこの log 自身を除き，利用箇所を先頭にする．
        Error.captureStackTrace(trace, log)

        const record = config.formatRecord(event, fields)

        pinoLogger[level](
          {
            ...record.fields,

            // 基盤が管理する項目は，アプリの追加項目より後で設定する．
            event,
            source:
              caller === undefined
                ? undefined
                : {
                    file: caller.scriptName,
                    line: caller.lineNumber,
                    column: caller.columnNumber,
                    function: caller.functionName,
                  },
            stack: trace.stack,
          },
          record.message,
        )
      } catch {
        // 一件のログの整形・記録に失敗しても，アプリの処理へ例外を伝えない．
        // 同じ障害をここから再びログへ記録することもしない．
      }
    }

  // Object.fromEntries はキーごとの対応を型として保持しないため，
  // 一覧から各メソッドを生成しているこの境界でだけ型を補う．
  const logger = Object.fromEntries(
    config.levels.map((level) => [level, createLogMethod(level)] as const),
  ) as Logger<L, Fields>

  return { logger, abortLogging, shutdownLogging }
}
