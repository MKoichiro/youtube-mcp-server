import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import { createLogging, summarizeCause, type LogRecord } from '../../lib/logger/index.ts'
import { formatMessage, type MessageParams } from '../../lib/message.ts'
import type { AppError } from '../result/index.ts'
import { LOG_LEVELS, readLoggingOptions } from './config.ts'

/** このアプリが一件のログへ渡す項目． */
export type LogFields = {
  /**
   * 処理の完了状態．error の有無からは補完しない．
   *
   * @remarks
   * cancelled は，要求の中止を確認して処理を終了したことを表す．
   * 中止理由や AppError を記録することは必須としない．
   */
  readonly outcome?: 'success' | 'failure' | 'cancelled'

  /** 所要時間のミリ秒数．有限な負数は 0 にし，非有限値は記録しない． */
  readonly durationMs?: number

  /** 終了理由など，利用箇所が選んだ説明用の識別子． */
  readonly reason?: string

  /** 起動・終了処理が選んだ終了コード．ロガー自体は終了コードを設定しない． */
  readonly exitCode?: number

  /**
   * msg に出すテンプレート．
   *
   * @remarks
   * 指定時は params の補完後の値を使って変数を展開する．
   * 省略時は error.message，error もなければ event を使う．
   * 生成済みの error.message は再展開しない．
   */
  readonly message?: string

  /**
   * メッセージの変数として使い，variables にも記録する値．
   *
   * @remarks
   * 指定時はこのオブジェクトを使い，AppError.params とマージしない．
   * 省略時は AppError.params を使う．
   * 元のオブジェクトを変更せず，公開可能な値だけを受け取る想定とする．
   */
  readonly params?: MessageParams

  /**
   * 診断するアプリのエラー．
   *
   * @remarks
   * name・code・message・stack を記録する．
   * cause が自身のプロパティとして存在する場合は，要約を externalCause に記録する．
   * 原因の message・stack・その他の追加属性は記録しない．
   *
   * このエラーの level は，明示的に呼んだログメソッドのレベルを変更しない．
   */
  readonly error?: AppError
}

// Tool 名や処理 ID は，MCP アプリの診断方針なのでアプリ側で管理する．
// lib/logger は，このコンテキストの存在や構造を知る必要がない．
const logContext = new AsyncLocalStorage<{ logContextId: string; toolName: string }>()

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
 * アプリ固有の入力を，ロギング基盤へ渡す一件分のデータに変換する．
 *
 * @remarks
 * 記録する項目をここで選び，LogFields 全体をそのまま展開しない．
 * event・source・最上位の stack は基盤側が追加する．
 */
const formatRecord = (event: string, fields: LogFields = {}): LogRecord => {
  const context = logContext.getStore()
  const appError = fields.error
  const variables = fields.params ?? appError?.params

  const message =
    fields.message === undefined
      ? (appError?.message ?? formatMessage(event, variables))
      : formatMessage(fields.message, variables)

  return {
    message,
    fields: {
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

              // エラーの発生位置．ログを記録した位置とは分けて保持する．
              stack: appError.stack,

              // cause の省略と，cause: undefined の明示を区別する．
              externalCause: Object.hasOwn(appError, 'cause')
                ? summarizeCause(appError.cause)
                : undefined,
            },
      variables,
    },
  }
}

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
  formatRecord,
})
