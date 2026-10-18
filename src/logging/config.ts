import { z } from 'zod'
import type { Level } from 'pino'
import type { LoggingOptions } from '../../lib/logger/index.ts'
import { SERVER_INFO } from '../serverInfo.ts'

/**
 * このアプリが公開・受理するログレベルの唯一の一覧．
 *
 * @remarks
 * ログメソッド，LogLevel，環境変数の検証を，すべてこの一覧から作る．
 * satisfies により，Pino が扱えない名前の混入も型検査で検出する．
 */
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const satisfies readonly Level[]

/** このアプリで使用するログレベル． */
export type LogLevel = (typeof LOG_LEVELS)[number]

/** 未設定・不正な LOG_LEVEL に対する既定値． */
export const LOG_LEVEL_FALLBACK = 'info' satisfies LogLevel

// 外部入力の検証はアプリ側で行い，基盤には確定したレベルを渡す．
// catch により，undefined や空文字，未対応の文字列も既定値へ変換する．
const logLevelSchema = z.enum(LOG_LEVELS).catch(LOG_LEVEL_FALLBACK)

/**
 * 環境変数とアプリの定義から，ロギング基盤へ渡す設定を作る．
 *
 * @remarks
 * createLogging に関数として渡し，最初のログ呼び出し時に実行する．
 * モジュールの import 時には環境変数を読み取らない．
 *
 * LOG_LEVEL は trim するが，小文字への変換は行わない．
 * 例えば INFO は未対応として info にフォールバックする．
 *
 * API キーがないことは，ここではエラーにしない．
 * 設定不足による起動失敗もログへ記録する必要があるため，
 * API キーの必須検証はサーバーの起動処理が担当する．
 *
 * @param env - 読み取る環境変数．省略時は呼び出した時点の process.env．
 * @returns ロギング基盤の初期化に使う設定．
 */
export const readLoggingOptions = (
  env: Readonly<NodeJS.ProcessEnv> = process.env,
): LoggingOptions<LogLevel> => {
  const apiKey = env.YOUTUBE_API_KEY?.trim()

  return {
    level: logLevelSchema.parse(env.LOG_LEVEL?.trim()),

    // 共通項目に何を記録するかも，このアプリの方針として決める．
    base: {
      name: SERVER_INFO.name,
      serverVersion: SERVER_INFO.version,
      pid: process.pid,
    },

    // 基盤には，環境変数名ではなく伏せる値だけを渡す．
    redactValues: apiKey ? [apiKey] : [],

    // 現在のバッファ上限と再試行回数を維持する．
    maxBufferBytes: 256 * 1024,
    maxRetries: 3,
  }
}
