import type { AppError } from '../../result/appError.ts'
import type { LOG_LEVELS } from './constants.ts'
import type { MessageParams } from '../../message.ts'

/** `logger` のメソッドで指定する出力レベル．環境設定による最低レベルとは別に選ぶ． */
export type LogLevel = (typeof LOG_LEVELS)[number]

/**
 * 一件のログへ加える処理結果，メッセージの変数，診断対象の `AppError`．
 *
 * @remarks
 * 全項目を省略できる．未指定の項目は，各項目の補完規則に該当する場合を除いて記録しない．
 * `logger` は宣言した項目だけを読み，このオブジェクト全体をログへ展開しない．
 * 入力動画 URL，API の応答本文，秘密情報を各項目へ渡さず，公開可能な内容を選ぶ．
 */
export type LogFields = {
  /** 処理の成否．`error` の有無からは補完せず，省略時は記録しない． */
  readonly outcome?: 'success' | 'failure'
  /** 呼び出し側で計測した所要時間のミリ秒数．有限な負数は 0 にし，省略時や非有限値は記録しない． */
  readonly durationMs?: number
  /** 終了理由など，呼び出し側が選んだ説明用の識別子．省略時は記録しない． */
  readonly reason?: string
  /** 起動処理が選んだ終了コード．省略時は記録せず，プロセスの終了コードの設定や値の検証も行わない． */
  readonly exitCode?: number
  /**
   * `msg` に出すテンプレート．
   *
   * @remarks
   * 指定時は `params` の補完後の値で名前付き変数を置換する．
   * 省略時は `error.message`，`error` がなければ同じ変数で整形した `event` を使う．
   * `error.message` は生成済みとして再展開せず，この項目を指定しても書き換えない．
   */
  readonly message?: string
  /**
   * テンプレートの変数として使い，ログの `variables` に記録する任意の項目．
   *
   * @remarks
   * 指定時はこのオブジェクトだけを使い，`AppError.params` とマージしない．
   * 省略時は `AppError.params` を使い，`error` もなければ `variables` を記録しない．
   * `AppError.params` 自体は変更しない．値の検査は行わないため，公開可能な内容だけを渡す．
   */
  readonly params?: MessageParams
  /**
   * 診断する `AppError`．省略時はログの `error` 項目を記録しない．
   *
   * @remarks
   * `name`，`code`，`message`，`stack` を記録する．取得できない `stack` は JSON から省略する．
   * `error.stack` は `AppError` の作成位置を表し，ログ呼び出し位置を表す最上位の `stack` と分ける．
   * `cause` が自身のプロパティとして存在すれば，その要約を `error.externalCause` に付ける．
   * 原因が `Error` なら名前・コード・次の原因を，それ以外なら値の種類だけを要約する．
   * 原因の `message`・`stack`・追加属性は，失敗分類にかかわらず記録しない．
   * このオブジェクトの `level` は出力レベルを変更しない．
   */
  readonly error?: AppError
}
