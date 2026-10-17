import { errorConfigs, type ErrorName } from './errorConfigs.ts'
import { formatMessage, type MessageParams } from '../message.ts'
import type { AppErrorOptions } from './types.ts'

export type { ErrorName } from './errorConfigs.ts'

/**
 * 失敗分類に対応する公開用の説明，作成時点のスタック，原因を保持するエラー．
 *
 * @remarks
 * `Error` を継承し，`message`，`stack`，`cause` を参照できる．
 * 生成した `AppError` 自体を自動で投げたり，ログへ出力したりしない．
 * `Result` の失敗値として返す場合は，`failure` で生成するとその呼び出し位置をスタックに残せる．
 * `params` は同じ参照を保持するが，`message` は生成時に確定し，以後の変更には追従しない．
 */
export class AppError extends Error {
  /** このエラーを作成した際の失敗分類． */
  override readonly name: ErrorName
  /** 補間用の値．未使用の項目も含めて同じ参照を保持し，省略時は空のオブジェクトにする． */
  readonly params: MessageParams

  /**
   * 分類に対応する公開用メッセージを生成し，作成位置のスタックを取得する．
   *
   * @remarks
   * スタックにはこのコンストラクター自身のフレームを含めない．
   * `cause` は親の `Error` に渡して保持し，公開用メッセージの生成には使わない．
   * 原因が `Error` の場合も，そのスタックやメッセージを書き換えない．
   * メッセージの置換規則は {@link formatMessage} に従う．
   *
   * @param name - 失敗分類の名前．`errorConfigs` のキーのいずれか．
   * @param options - 補間用の `params` と原因の `cause`．省略時はどちらも未指定．
   * @throws `params` の値の取得や文字列化で発生した例外をそのまま伝える．
   *
   * @example
   * ```ts
   * import { errorNames as EN } from '../lib/result/index.ts'
   *
   * const error = new AppError(EN.YOUTUBE_HTTP_ERROR, { params: { httpStatus: 403 } })
   * error.message // => 'YouTube API returned HTTP 403.'
   * error.code // => 3003
   * ```
   */
  constructor(name: ErrorName, options: AppErrorOptions = {}) {
    super(formatMessage(errorConfigs[name].message, options.params), options)
    this.name = name
    this.params = options.params ?? {}
    Error.captureStackTrace(this, AppError)
  }

  /**
   * アプリケーションで定義したエラー番号を返す．
   *
   * @remarks
   * `name` に対応する `errorConfigs` の値を参照する．
   * 原因となった Node.js の例外などが持つ `code` とは別の番号体系である．
   */
  get code(): number {
    return errorConfigs[this.name].code
  }

  /**
   * この分類の失敗に対する推奨ログレベルを返す．
   *
   * @remarks
   * `name` に対応する `errorConfigs` の値を参照する．
   * `logger.info()` などで明示した出力レベルを変更するものではない．
   */
  get level(): 'info' | 'warn' | 'error' {
    return errorConfigs[this.name].level
  }
}
