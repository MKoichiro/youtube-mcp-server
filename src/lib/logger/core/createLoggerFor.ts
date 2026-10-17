import { getCallSites } from 'node:util'
import { summarizeCause } from './summarizeCause.ts'
import { getPinoLogger } from './loggerManager.ts'
import { formatMessage } from '../../message.ts'
import type { LogLevel, LogFields } from './types.ts'
import { logContext } from './withLogContext.ts'

/**
 * 指定した出力レベルを使うログメソッドを生成する．
 *
 * @remarks
 * 生成したメソッドは共有する Pino を呼び出し時に取得し，受付停止中や最低レベル未満なら戻る．
 * 出力対象だけに，現在のログコンテキスト，メッセージ，例外の情報，呼び出し位置を付ける．
 * `getCallSites` と `Error.captureStackTrace` を生成した関数内で呼び，利用側の位置を記録する．
 * メッセージの整形や直列化などで例外が発生した場合は，その一件を記録せずに戻る．
 *
 * @param level - 生成したメソッドの出力レベル．渡された `AppError.level` では変更しない．
 * @returns `event` と省略可能な `fields` を受け取り，出力完了を待たずに戻る関数．
 * `fields` の既定値は空オブジェクトで，戻り値はない．
 */
export const createLoggerFor = (level: LogLevel) =>
  function log(event: string, fields: LogFields = {}): void {
    const pinoLogger = getPinoLogger()
    if (pinoLogger === undefined) {
      return
    }

    try {
      if (!pinoLogger.isLevelEnabled(level)) {
        return
      }

      // tool 処理フローの先頭でエンハンサーで RAM に登録済みの logContextId などのコンテキストを取得
      const context = logContext.getStore()

      const appError = fields.error

      const variables = fields.params ?? appError?.params

      // logger.*() を実行した場所を取得
      const caller = getCallSites(2, { sourceMap: true })[1]

      // log 到達までのスタックトレースを作成
      const trace = { name: 'Log', message: event, stack: undefined as string | undefined }
      Error.captureStackTrace(trace, log)

      // fields.params に格納された変数をメッセージに埋め込む
      const message =
        fields.message === undefined
          ? (appError?.message ?? formatMessage(event, variables))
          : formatMessage(fields.message, variables)

      // ログを出力キューに追加
      pinoLogger[level](
        {
          event,
          logContextId: context?.logContextId,
          toolName: context?.toolName,
          outcome: fields.outcome,
          durationMs:
            typeof fields.durationMs === 'number' && Number.isFinite(fields.durationMs)
              ? Math.max(0, fields.durationMs)
              : undefined,
          reason: fields.reason,
          exitCode: fields.exitCode,
          error:
            appError === undefined
              ? undefined
              : {
                  name: appError.name,
                  code: appError.code,
                  message: appError.message,
                  stack: appError.stack,
                  externalCause: Object.hasOwn(appError, 'cause')
                    ? summarizeCause(appError.cause)
                    : undefined,
                },
          variables,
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
        message,
      )
    } catch {
      // 直列化できない一件だけを捨て，受付済みのログの出力は続ける．
    }
  }
