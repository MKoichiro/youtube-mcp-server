import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import { createLogging } from '../../lib/logger/index.ts'
import { LOG_LEVELS, readLoggingOptions } from './config.ts'
import { formatRecord, type LogContext, type LogFields } from './formatRecord.ts'

export type { LogFields } from './formatRecord.ts'

// Tool 名や処理 ID は，MCP アプリの診断方針なのでアプリ側で管理する．
// lib/logger は，このコンテキストの存在や構造を知る必要がない．
const logContext = new AsyncLocalStorage<LogContext>()

/**
 * Tool の一回の処理に対応するログコンテキストを作り，処理を実行する．
 *
 * @remarks
 * callback 内で開始した非同期処理にも，同じコンテキストを引き継ぐ．
 * callback の戻り値をそのまま返すため，Promise の場合もその参照を保持する．
 * callback の例外を捕捉したり，ログを自動記録したりはしない．
 *
 * @param toolName - 実行する Tool の名前．
 * @param callback - コンテキスト内で実行する処理．
 * @returns callback の戻り値．
 */
export const withLogContext = <T>(toolName: string, callback: () => T): T =>
  logContext.run({ logContextId: randomUUID(), toolName }, callback)

/**
 * このアプリ全体で共有するロギング基盤．
 *
 * @remarks
 * メソッドと管理状態だけをここで生成する．
 * 環境変数の読み取りと出力先の生成は，初回のログ呼び出しまで行わない．
 *
 * 返されたメソッドをそのまま公開し，
 * logger.info などの呼び出し位置が余分なラッパーに置き換わることを防ぐ．
 */
export const { logger, abortLogging, shutdownLogging } = createLogging({
  levels: LOG_LEVELS,
  readOptions: readLoggingOptions,
  formatRecord: (event, fields: LogFields = {}) =>
    formatRecord(event, fields, logContext.getStore()),
})
