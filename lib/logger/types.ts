import type { Level } from 'pino'

/** 一つのレベルでログを記録するメソッド． */
export type LogMethod<Fields> = (event: string, fields?: Fields) => void

/**
 * 指定されたログレベルごとのメソッド．
 *
 * @remarks
 * L が debug | info なら，debug と info のメソッドだけを持つ型になる．
 * メソッド名を別の場所で手動列挙する必要はない．
 */
export type Logger<L extends Level, Fields> = {
  readonly [K in L]: LogMethod<Fields>
}

/**
 * アプリ固有の入力を，出力可能な形へ変換した一件分のログ．
 *
 * @remarks
 * message は Pino の msg に渡す．
 * fields は構造化ログの追加項目として使う．
 *
 * event・source・stack は基盤側が設定する予約項目とし，
 * fields に同じ名前があっても基盤側の値を優先する．
 */
export type LogRecord = {
  readonly fields: Readonly<Record<string, unknown>>
  readonly message: string
}

/** 出力先の初期化時に受け取る設定． */
export type LoggingOptions<L extends Level> = {
  /** 出力する最小のログレベル． */
  readonly level: L

  /** すべてのログへ付けるアプリ名・バージョンなどの共通項目． */
  readonly base: Readonly<Record<string, unknown>>

  /**
   * JSON の文字列値から除去する秘密情報の値．
   *
   * @remarks
   * 空文字列は無視する．
   * プロパティ名や URL エンコードされた表現まで検出する機能ではない．
   */
  readonly redactValues: readonly string[]

  /** 非同期出力先に保持する未出力データの上限バイト数． */
  readonly maxBufferBytes: number

  /** 一時的な出力障害に対する再試行回数の上限． */
  readonly maxRetries: number
}

/**
 * ロギング基盤を組み立てるための定義．
 *
 * @remarks
 * levels と formatRecord は生成時に受け取る．
 * readOptions は初回のログ呼び出し時に実行し，
 * アプリのモジュールを import しただけでは出力先を作らない．
 */
export type LoggingConfig<L extends Level, Fields> = {
  readonly levels: readonly L[]
  // levels だけから L を推論し，設定値によって公開メソッドの型を広げない．
  readonly readOptions: () => LoggingOptions<NoInfer<L>>
  readonly formatRecord: (event: string, fields?: Fields) => LogRecord
}
