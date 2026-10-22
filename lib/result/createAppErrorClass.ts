import { formatMessage, type MessageParams } from '../message.ts'

/**
 * 一つの失敗分類に対応する定義．
 *
 * @remarks
 * Level は利用側が指定するログレベルの型．
 * このモジュール自体は Pino やアプリの LOG_LEVELS に依存しない．
 */
export type ErrorDefinition<Level extends string = string> = {
  readonly code: number
  readonly level: Level
  readonly message: string
}

/** エラーのメッセージへ渡す変数と，元の失敗原因． */
export type AppErrorOptions = {
  /**
   * メッセージの名前付き変数と，追加の診断情報．
   *
   * @remarks
   * 指定されたオブジェクトを複製せずに保持する．
   * 省略時は，エラーごとに新しい空オブジェクトを作る．
   */
  readonly params?: MessageParams

  /**
   * 元の失敗原因．Error 以外の値も指定できる．
   *
   * @remarks
   * キーを省略した場合と，cause: undefined を指定した場合を区別する．
   * Error の標準コンストラクターへ options をそのまま渡して保持する．
   */
  readonly cause?: unknown
}

/**
 * アプリ固有の失敗分類を使う AppError クラスを生成する．
 *
 * @remarks
 * アプリの組み立て時に一度呼び，返されたクラスを共有して使う．
 * 呼び出すたびに別のクラスが生成されるため，
 * 別々に生成したクラスのインスタンスは instanceof でも区別される．
 *
 * Name は configs のキーから，Level は各定義の level から推論する．
 * そのため，定義にない失敗名は TypeScript の型検査で検出できる．
 *
 * configs は複製・凍結しない．利用側は定義を変更せずに使用する．
 * この関数や生成されたクラス自体は，ログを記録しない．
 *
 * @param configs - 失敗名ごとの番号，ログレベル，メッセージテンプレート．
 * @returns 指定された定義を参照する AppError クラス．
 */
export const createAppErrorClass = <Name extends string, Level extends string>(
  configs: Readonly<Record<Name, ErrorDefinition<Level>>>,
) => {
  return class AppError extends Error {
    override readonly name: Name
    readonly params: MessageParams

    constructor(name: Name, options: AppErrorOptions = {}) {
      // message は生成時に一度だけ整形する．
      // options をそのまま渡し，cause の有無も標準の Error と同じように保持する．
      super(formatMessage(configs[name].message, options.params), options)

      this.name = name
      this.params = options.params ?? {}

      // stack の先頭を，このコンストラクターを呼んだ場所にする．
      Error.captureStackTrace(this, AppError)
    }

    /** 失敗分類に対応する公開用の番号． */
    get code(): number {
      return configs[this.name].code
    }

    /**
     * 失敗分類に対応する推奨ログレベル．
     *
     * @remarks
     * 値を取得するだけで，ログ出力やレベルの変更は行わない．
     */
    get level(): Level {
      return configs[this.name].level
    }
  }
}
