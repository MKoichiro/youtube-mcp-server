import type { AppError } from './appError.ts'
import type { MessageParams } from '../message.ts'

export type { MessageParams } from '../message.ts'
export type { ErrorName } from './errorConfigs.ts'
export type { AppError } from './appError.ts'

/**
 * 成功値，または分類済みの失敗を呼び出し元へ返すための結果．
 *
 * @remarks
 * `ok` で成功と失敗を判定してから，対応する `data` または `error` を参照する．
 * 失敗を別の関数へ伝える場合は，元の `Result` をそのまま返すと発生位置と原因を保てる．
 *
 * @typeParam T - 成功時に保持する値の型．
 */
export type Result<T> =
  | {
      /** 処理が成功したことを示す． */
      readonly ok: true
      /** 成功時の値． */
      readonly data: T
    }
  | {
      /** 処理が失敗したことを示す． */
      readonly ok: false
      /** 発生位置と原因を保持する分類済みのエラー． */
      readonly error: AppError
    }

/** `AppError` に渡す，メッセージの補間用の値と失敗の原因． */
export type AppErrorOptions = {
  /**
   * 公開用メッセージの補間とログに使用する値．
   *
   * @remarks
   * 省略時は `AppError.params` を空のオブジェクトにする．
   * 指定したオブジェクトは複製せず，同じ参照を保持する．
   * 値の検査や秘密情報の除去は行わないため，公開可能な情報だけを渡す．
   */
  readonly params?: MessageParams
  /**
   * 失敗の原因となった値．
   *
   * @remarks
   * `Error` に限らず，`null` や `undefined` も `Error.cause` としてそのまま保持する．
   * 省略時は `cause` プロパティを作らず，参照すると `undefined` になる．
   * 公開用メッセージの生成には使用しない．
   */
  readonly cause?: unknown
}
