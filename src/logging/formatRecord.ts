import { summarizeCause } from '#lib/logger/summarizeCause'
import type { LogRecord } from '#lib/logger/types'
import { formatMessage, type MessageParams } from '#lib/message'
import type { AppError } from '#src/errors/index'

/** Tool の一回の処理を識別する情報． */
export type LogContext = {
  readonly logContextId: string
  readonly toolName: string
}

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

/**
 * アプリ固有の入力を，ロギング基盤へ渡す一件分のデータに変換する．
 *
 * @remarks
 * 記録する項目をここで選び，LogFields 全体をそのまま展開しない．
 * event・source・最上位の stack は基盤側が追加する．
 *
 * @param event - ログの出来事を示す識別子．message と error がない場合の本文にも使う．
 * @param fields - 記録するアプリ固有の情報．省略時は空のオブジェクト．
 * @param context - Tool 呼び出しを識別する情報．省略時は関連項目を付けない．
 * @returns 本文と，基盤へ渡すフィールドを持つ一件分のデータ．
 */
export const formatRecord = (
  event: string,
  fields: LogFields = {},
  context?: LogContext,
): LogRecord => {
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
